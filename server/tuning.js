'use strict';

// Tuning screen backend: runs a simulation for a set of parameters without touching
// the running game, keeps saved parameter sets on disk, and puts a set live.
//
// A parameter set is { paytable, spins, baseReels }:
//   paytable   symbol -> { 3, 4, 5 } in line bets
//   spins      free spins awarded: spins.base for 3, 4 and 5 scatters in the base game,
//              spins.level2 and spins.level3 for what those levels start with
//   baseReels  the base game reel sets, [{ id, name, weight, seed, counts }]: a spin is
//              drawn from one of them with a chance in proportion to its weight.
//              counts holds, per reel, how many of each symbol are on the strip. seed
//              decides the order of the symbols; null keeps the strips the game has
//              now, as long as the counts still match them.
// The simulation runs in a child process
// (scripts/tune_worker.js), so the game stays responsive and its paytable untouched.

const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const config = require('./game/config');
const { buildSet } = require('../scripts/lib/strips');

const SAVE_DIR = path.join(__dirname, '..', 'data', 'tuning');
const WORKER = path.join(__dirname, '..', 'scripts', 'tune_worker.js');
const SIM_TIMEOUT_MS = 120000;
const COUNTS = [3, 4, 5];
const MAX_PAY = 100000;
const MAX_SPINS = 50;
const MAX_ON_REEL = 200; // of one symbol
const MIN_STRIP = 12;
// The base game reel sets, in the order the tuning screen lists them.
const BASE_SETS = [
  { id: 'base', name: 'Base reels' },
  { id: 'baseRich', name: 'Scatter-rich reels' },
];
const BASE_SYMBOLS = [...Object.keys(config.PAYTABLE), config.SCATTER];
let revision = 1; // goes up with every push, so open games fetch the rules again

// Returns a clean copy of the paytable, or null if it is not one: every paying symbol
// with a whole, non-negative payout for 3, 4 and 5 of a kind.
function cleanPaytable(paytable) {
  if (!paytable || typeof paytable !== 'object') return null;
  const out = {};
  for (const symbol of Object.keys(config.PAYTABLE)) {
    const row = paytable[symbol];
    if (!row) return null;
    out[symbol] = {};
    for (const count of COUNTS) {
      const pay = Number(row[count]);
      if (!Number.isInteger(pay) || pay < 0 || pay > MAX_PAY) return null;
      out[symbol][count] = pay;
    }
  }
  return out;
}

// Returns a clean copy of the spins awarded, or null: whole numbers from 1 to MAX_SPINS.
function cleanSpins(spins) {
  const ok = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_SPINS;
  if (!spins || typeof spins !== 'object' || !spins.base) return null;
  const base = {};
  for (const count of COUNTS) {
    if (!ok(spins.base[count])) return null;
    base[count] = spins.base[count];
  }
  return ok(spins.level2) && ok(spins.level3) ? { base, level2: spins.level2, level3: spins.level3 } : null;
}

// How many of each base game symbol a reel set carries, per reel.
const countsOf = (strips) => strips.map((strip) =>
  Object.fromEntries(BASE_SYMBOLS.map((symbol) => [symbol, strip.filter((s) => s === symbol).length])));
const sameCounts = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Returns a clean copy of the base reel sets, or null. Left out, the live ones are used
// (sets saved before the reels could be tuned).
function cleanBaseReels(baseReels) {
  if (baseReels === undefined) return liveBaseReels();
  if (!Array.isArray(baseReels) || baseReels.length !== BASE_SETS.length) return null;
  const out = [];
  for (const [i, set] of BASE_SETS.entries()) {
    const given = baseReels[i];
    if (!given || given.id !== set.id || !Array.isArray(given.counts) || given.counts.length !== config.REELS) return null;
    const weight = Number(given.weight);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1e6) return null;
    const seed = given.seed === null || given.seed === undefined ? null : Number(given.seed);
    if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > 2 ** 31)) return null;
    const counts = [];
    for (const reel of given.counts) {
      const row = {};
      for (const symbol of BASE_SYMBOLS) {
        const n = Number(reel && reel[symbol]);
        if (!Number.isInteger(n) || n < 0 || n > MAX_ON_REEL) return null;
        row[symbol] = n;
      }
      // Scatters are spaced out so that a reel never shows two: that needs room.
      const others = Object.values(row).reduce((a, b) => a + b, 0) - row[config.SCATTER];
      if (others < MIN_STRIP || others < 3 * row[config.SCATTER]) return null;
      counts.push(row);
    }
    out.push({ id: set.id, name: set.name, weight, seed, counts });
  }
  return out.some((set) => set.weight > 0) ? out : null;
}

function liveBaseReels() {
  const rich = config.RICH_REELS.chance;
  const weights = [Math.round((1 - rich) * 10000) / 100, Math.round(rich * 10000) / 100];
  return BASE_SETS.map((set, i) => ({ id: set.id, name: set.name, weight: weights[i], seed: null, counts: countsOf(config.REEL_SETS[set.id]) }));
}

// Puts a parameter set into the game config of this process.
function applyTo(params) {
  const total = params.baseReels.reduce((sum, set) => sum + set.weight, 0);
  config.RICH_REELS.chance = params.baseReels[1].weight / total;
  for (const set of params.baseReels) {
    const live = config.REEL_SETS[set.id];
    if (set.seed === null && sameCounts(set.counts, countsOf(live))) continue; // the strips as they are
    // The strips are rewritten in place, so everything that holds them sees the change.
    buildSet(set.counts, set.seed === null ? 1 : set.seed).forEach((strip, reel) => live[reel].splice(0, live[reel].length, ...strip));
  }
  for (const [symbol, row] of Object.entries(params.paytable)) Object.assign(config.PAYTABLE[symbol], row);
  Object.assign(config.FREE_SPINS.awards, params.spins.base);
  config.FREE_SPINS.levelSpins[2] = params.spins.level2;
  config.FREE_SPINS.levelSpins[3] = params.spins.level3;
}

// Returns a clean parameter set, or null.
function cleanParams(params) {
  const paytable = cleanPaytable(params && params.paytable);
  const spins = params && params.spins === undefined ? liveParams().spins : cleanSpins(params && params.spins);
  const baseReels = cleanBaseReels(params && params.baseReels);
  return paytable && spins && baseReels ? { paytable, spins, baseReels } : null;
}

// The parameters the game runs on now.
const liveParams = () => ({
  paytable: cleanPaytable(config.PAYTABLE),
  spins: { base: { ...config.FREE_SPINS.awards }, level2: config.FREE_SPINS.levelSpins[2], level3: config.FREE_SPINS.levelSpins[3] },
  baseReels: liveBaseReels(),
});

// Puts a parameter set live, for every round from now on.
function push(params) {
  applyTo(params);
  revision += 1;
}

// Runs the simulation for a parameter set; resolves with its stats.
function simulate(params) {
  return new Promise((resolve, reject) => {
    const child = fork(WORKER, [], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    const timer = setTimeout(() => { child.kill(); reject(new Error('The simulation took too long.')); }, SIM_TIMEOUT_MS);
    child.once('message', (stats) => { clearTimeout(timer); resolve(stats); child.kill(); });
    child.once('error', (err) => { clearTimeout(timer); reject(err); });
    child.once('exit', (code) => { clearTimeout(timer); if (code) reject(new Error('The simulation failed.')); });
    child.send(params);
  });
}

// Saved sets: one JSON file each, named by the user.
const cleanName = (name) => String(name || '').trim().replace(/[^\w .-]/g, '').slice(0, 60);
const fileFor = (name) => path.join(SAVE_DIR, `${name}.json`);

function listSaved() {
  if (!fs.existsSync(SAVE_DIR)) return [];
  return fs.readdirSync(SAVE_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
}

function save(name, params) {
  fs.mkdirSync(SAVE_DIR, { recursive: true });
  fs.writeFileSync(fileFor(name), `${JSON.stringify(params, null, 2)}\n`);
}

function load(name) {
  if (!listSaved().includes(name)) return null;
  return cleanParams(JSON.parse(fs.readFileSync(fileFor(name), 'utf8')));
}

module.exports = { BASE_SYMBOLS, cleanParams, cleanName, liveParams, applyTo, push, revision: () => revision, simulate, listSaved, save, load };
