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
// The simulation runs in child processes (scripts/tune_worker.js), several side by
// side, so the game stays responsive and its paytable untouched.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const config = require('./game/config');
const { buildSet } = require('../scripts/lib/strips');
const { WIN_EDGES } = require('../scripts/lib/math');

const SAVE_DIR = path.join(__dirname, '..', 'data', 'tuning');
const WORKER = path.join(__dirname, '..', 'scripts', 'tune_worker.js');
const SIM_TIMEOUT_MS = 20 * 60 * 1000;
const COUNTS = [3, 4, 5];
const MAX_PAY = 100000;
const MAX_SPINS = 50;
const MAX_ON_REEL = 200; // of one symbol
const MIN_STRIP = 12;
// The base game reel sets, in the order the tuning screen lists them.
const BASE_SETS = config.BASE_REELS;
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
      if (others < MIN_STRIP || others < (2 + (set.stack || 1)) * row[config.SCATTER]) return null;
      counts.push(row);
    }
    out.push({ id: set.id, name: set.name, weight, seed, counts });
  }
  return out.some((set) => set.weight > 0) ? out : null;
}

function liveBaseReels() {
  // Weights are shown as the share of spins, in percent.
  const chances = config.baseReels();
  return BASE_SETS.map((set, i) => ({ id: set.id, name: set.name, weight: Math.round(chances[i].chance * 10000) / 100, seed: null, counts: countsOf(config.REEL_SETS[set.id]) }));
}

// Puts a parameter set into the game config of this process.
function applyTo(params) {
  params.baseReels.forEach((set, i) => {
    config.BASE_REELS[i].weight = set.weight;
  });
  for (const [i, set] of params.baseReels.entries()) {
    const live = config.REEL_SETS[set.id];
    if (set.seed === null && sameCounts(set.counts, countsOf(live))) continue; // the strips as they are
    // The strips are rewritten in place, so everything that holds them sees the change.
    buildSet(set.counts, set.seed === null ? 1 : set.seed, config.BASE_REELS[i].stack || 1).forEach((strip, reel) => live[reel].splice(0, live[reel].length, ...strip));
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

// Sizes the simulation can run at, in base game spins; free spins features are a tenth.
const SIZES = [1, 2, 3, 5, 8, 10, 12, 15, 20, 50].map((millions) => millions * 1e6);
const machine = () => {
  const cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
  return { cores, defaultCores: Math.max(1, Math.floor(cores / 2)), sizes: SIZES, defaultSize: SIZES[0] };
};

// Returns clean simulation options: { cores, baseSpins }, with the defaults for
// anything missing or out of range.
function cleanOptions(options) {
  const m = machine();
  const cores = Number(options && options.cores);
  const baseSpins = Number(options && options.baseSpins);
  return {
    cores: Number.isInteger(cores) && cores >= 1 && cores <= m.cores ? cores : m.defaultCores,
    baseSpins: SIZES.includes(baseSpins) ? baseSpins : m.defaultSize,
  };
}

// One worker process simulating a share of the sample; resolves with its raw counts.
function runWorker(job) {
  return new Promise((resolve, reject) => {
    const child = fork(WORKER, [], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    const timer = setTimeout(() => { child.kill(); reject(new Error('The simulation took too long.')); }, SIM_TIMEOUT_MS);
    child.once('message', (result) => { clearTimeout(timer); resolve(result); child.kill(); });
    child.once('error', (err) => { clearTimeout(timer); reject(err); });
    child.once('exit', (code) => { clearTimeout(timer); if (code) reject(new Error('The simulation failed.')); });
    child.send(job);
  });
}

// Runs the simulation for a parameter set on `cores` processes side by side, each with
// its own seed and share of the sample; resolves with the stats of all of them together.
async function simulate(params, options) {
  const { cores, baseSpins } = cleanOptions(options);
  const started = Date.now();
  const share = Math.floor(baseSpins / cores);
  const jobs = [];
  for (let i = 0; i < cores; i++) {
    const spins = i === cores - 1 ? baseSpins - share * (cores - 1) : share;
    jobs.push({ params, baseSpins: spins, features: Math.max(1, Math.round(spins / 10)), seed: i + 1 });
  }
  const parts = await Promise.all(jobs.map(runWorker));
  return { ...combine(parts), sample: { baseSpins, features: parts.reduce((sum, p) => sum + p.features.features, 0), cores }, seconds: (Date.now() - started) / 1000 };
}

// Adds up the raw counts of the workers and turns them into the stats the page shows.
function combine(parts) {
  const sum = (pick) => parts.reduce((total, part) => total + pick(part), 0);
  const addLists = (pick) => parts.reduce((total, part) => pick(part).map((n, i) => n + (total[i] || 0)), []);
  const base = {
    spins: sum((p) => p.base.spins), win: sum((p) => p.base.win), winSq: sum((p) => p.base.winSq),
    hits: sum((p) => p.base.hits), triggers: sum((p) => p.base.triggers),
    anticipations: sum((p) => p.base.anticipations), anticipationHits: sum((p) => p.base.anticipationHits),
    winBuckets: addLists((p) => p.base.winBuckets), lineCounts: addLists((p) => p.base.lineCounts),
    gaps: [].concat(...parts.map((p) => p.base.gaps)).sort((a, b) => a - b),
    triggerAt: [],
  };
  // The workers' spins are laid end to end: one long run of independent spins.
  let offset = 0;
  for (const part of parts) {
    for (const spin of part.base.triggerAt) base.triggerAt.push(offset + spin);
    offset += part.base.spins;
  }
  const features = { features: sum((p) => p.features.features), win: sum((p) => p.features.win), winSq: sum((p) => p.features.winSq), winP4: sum((p) => p.features.winP4) };
  const chance = parts[0].chance;

  const triggerChance = base.triggers / base.spins;
  const baseRtp = base.win / base.spins;
  const averageFeature = features.win / features.features;
  const fsRtp = averageFeature * triggerChance;
  // Standard deviation of one paid round (the spin plus the free spins it starts), in
  // bets. Round win = base win + (feature win, when one starts), so its second moment
  // is E[base^2] + 2 x chance x E[base] x E[feature] + chance x E[feature^2]; the base
  // win of a triggering spin is taken as an average one.
  const second = base.winSq / base.spins + 2 * triggerChance * baseRtp * averageFeature + triggerChance * (features.winSq / features.features);
  const sd = Math.sqrt(Math.max(0, second - (baseRtp + fsRtp) ** 2));
  const gapAt = (x) => (base.gaps.length ? base.gaps[Math.min(base.gaps.length - 1, Math.floor(x * base.gaps.length))] : null);
  const symbolCell = (symbol, count) => parts.reduce((total, part) => {
    const cell = (part.base.bySymbol[symbol] || {})[count];
    return cell ? { hits: total.hits + cell.hits, win: total.win + cell.win } : total;
  }, { hits: 0, win: 0 });
  // 95% confidence intervals for the headline figures: the figure give or take 1.96
  // standard errors. Base wins, the trigger count and the feature wins are treated as
  // independent samples (the features are simulated separately).
  const N = base.spins;
  const nF = features.features;
  const seBase = Math.sqrt(Math.max(0, base.winSq / N - baseRtp ** 2) / N);
  const seChance = Math.sqrt((triggerChance * (1 - triggerChance)) / N);
  const featureSq = features.winSq / nF;
  const seFeature = Math.sqrt(Math.max(0, featureSq - averageFeature ** 2) / nF);
  const seFs = Math.sqrt((triggerChance * seFeature) ** 2 + (averageFeature * seChance) ** 2);
  const hitRate = base.hits / N;
  const seHit = Math.sqrt((hitRate * (1 - hitRate)) / N);
  // The deviation: spread of the second moment, which the feature wins dominate.
  const seSecond = Math.sqrt((triggerChance ** 2 * Math.max(0, features.winP4 / nF - featureSq ** 2)) / nF + (featureSq * seChance) ** 2);
  const seSd = sd > 0 ? seSecond / (2 * sd) : 0;
  const around = (value, se) => [value - 1.96 * se, value + 1.96 * se];
  const chanceRange = around(triggerChance, seChance);
  const ci = {
    total: around(baseRtp + fsRtp, Math.sqrt(seBase ** 2 + seFs ** 2)),
    base: around(baseRtp, seBase),
    freeSpins: around(fsRtp, seFs),
    freeSpinsEvery: chanceRange[0] > 0 ? [1 / chanceRange[1], 1 / chanceRange[0]] : null,
    baseHitRate: around(hitRate, seHit),
    sd: around(sd, seSd),
  };
  return {
    sd,
    ci, // [low, high] per headline figure
    // Rough bands in common use for the deviation per spin; there is no official scale.
    volatility: sd < 5 ? 'Low' : sd < 10 ? 'Medium' : sd < 15 ? 'High' : 'Very high',
    rtp: { total: baseRtp + fsRtp, base: baseRtp, freeSpins: fsRtp },
    freeSpinsEvery: base.triggers ? base.spins / base.triggers : null, // paid spins per trigger
    baseHitRate: base.hits / base.spins,
    // Scatters in the base game: anticipations and the gaps between features. triggerAt
    // lists the spins that started a feature and chance is the exact trigger chance per
    // spin; the page counts features per chunk of spins from these, for any chunk size.
    baseScatter: {
      features: base.triggers,
      anticipations: base.anticipations,
      anticipationHits: base.anticipationHits, // anticipations that ended in a trigger
      meanGap: base.triggers ? base.spins / base.triggers : null,
      idealGap: 1 / chance,
      medianGap: gapAt(0.5),
      gap90: gapAt(0.9),
      longestGap: base.gaps.length ? base.gaps[base.gaps.length - 1] : null,
      triggerAt: base.triggerAt,
      chance,
    },
    // Winning base game spins by the size of the whole win (all lines), in bets:
    // [{ from, to, spins }], from exclusive, to inclusive (null = no upper end).
    baseWins: base.winBuckets.map((count, i) => ({ from: i ? WIN_EDGES[i - 1] : 0, to: i < WIN_EDGES.length ? WIN_EDGES[i] : null, spins: count })),
    // Winning base game spins by the number of lines that paid: [{ lines, spins }].
    baseLines: base.lineCounts.map((count, lines) => ({ lines, spins: count })).slice(1),
    // Base game line wins per symbol and length: { symbol: { 3|4|5: { hitRate, rtp } } },
    // hitRate in line wins per spin, rtp as a share of the bet.
    baseSymbols: Object.fromEntries(Object.keys(config.PAYTABLE).map((symbol) => [symbol, Object.fromEntries(COUNTS.map((count) => {
      const cell = symbolCell(symbol, count);
      return [count, { hitRate: cell.hits / base.spins, rtp: cell.win / base.spins }];
    }))])),
    averageFeature, // in bets
    // Free spins by level. `rtp` is the share of the bet: win per feature times how
    // often a feature starts.
    freeSpins: {
      features: nF,
      // Features that opened the level at least once / more than once, and all openings.
      visits: Object.fromEntries([2, 3].map((l) => [l, {
        any: sum((p) => p.features.visits[l].any), many: sum((p) => p.features.visits[l].many), opened: sum((p) => p.features.visits[l].opened),
      }])),
      // What the spins played on each level paid.
      levels: Object.fromEntries([1, 2, 3].map((l) => {
        const spins = sum((p) => p.features.perLevel[l].spins);
        const win = sum((p) => p.features.perLevel[l].win);
        return [l, { spins: spins / nF, hitRate: spins ? sum((p) => p.features.perLevel[l].hits) / spins : 0, win: win / nF, rtp: (win / nF) * triggerChance }];
      })),
      // Features by the highest level they reached, with the whole feature win.
      byTop: Object.fromEntries([1, 2, 3].map((l) => {
        const count = sum((p) => p.features.byTop[l].features);
        const win = sum((p) => p.features.byTop[l].win);
        return [l, { features: count, averageWin: count ? win / count : 0, rtp: (win / nF) * triggerChance }];
      })),
    },
  };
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

module.exports = { BASE_SYMBOLS, machine, cleanParams, cleanName, liveParams, applyTo, push, revision: () => revision, simulate, listSaved, save, load };
