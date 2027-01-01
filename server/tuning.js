'use strict';

// Tuning screen backend: runs a simulation for a set of parameters without touching
// the running game, keeps saved parameter sets on disk, and puts a set live.
//
// A parameter set is { paytable, mechanics }: the paytable (symbol -> { 3, 4, 5 } in
// line bets) and the free spins mechanics choices (game/mechanics.js). It is played on
// the custom math version. The simulation runs in a child process
// (scripts/tune_worker.js), so the game stays responsive and its paytable untouched.

const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const config = require('./game/config');
const mathVersions = require('./game/mathVersions');
const mechanicsLib = require('./game/mechanics');

const SAVE_DIR = path.join(__dirname, '..', 'data', 'tuning');
const WORKER = path.join(__dirname, '..', 'scripts', 'tune_worker.js');
const SIM_TIMEOUT_MS = 120000;
const COUNTS = [3, 4, 5];
const MAX_PAY = 100000;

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

// Returns a clean parameter set, or null.
function cleanParams(params) {
  const paytable = cleanPaytable(params && params.paytable);
  return paytable ? { paytable, mechanics: mechanicsLib.clean(params.mechanics) } : null;
}

// The parameters the game runs on now.
const liveParams = () => ({ paytable: cleanPaytable(config.PAYTABLE), mechanics: mathVersions.getMechanics() });

// Puts a parameter set live: the paytable for every round from now on (it is shared by
// all math versions), the mechanics, and the custom version as the one in use.
function push(params) {
  for (const [symbol, row] of Object.entries(params.paytable)) Object.assign(config.PAYTABLE[symbol], row);
  mathVersions.setMechanics(params.mechanics);
  mathVersions.select(mathVersions.CUSTOM_ID);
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

module.exports = { cleanParams, cleanName, liveParams, push, simulate, listSaved, save, load };
