'use strict';

// Child process of the tuning screen (server/tuning.js): receives a parameter set,
// applies it to this process only, simulates the base game and the free spins
// separately, and sends the stats back.

const config = require('../server/game/config');
const mathVersions = require('../server/game/mathVersions');
const math = require('./lib/math');

const BASE_SPINS = 1000000;
const FEATURES = 100000;

process.once('message', (params) => {
  const started = Date.now();
  for (const [symbol, row] of Object.entries(params.paytable)) Object.assign(config.PAYTABLE[symbol], row);
  mathVersions.setMechanics(params.mechanics);
  const version = mathVersions.CUSTOM_ID;
  const base = math.simulateBase(BASE_SPINS, 1, version);
  const features = math.simulateFeatures(FEATURES, 1, version);
  const triggerChance = base.triggers / base.spins;
  const baseRtp = base.average;
  const fsRtp = features.average * triggerChance;
  process.send({
    rtp: { total: baseRtp + fsRtp, base: baseRtp, freeSpins: fsRtp },
    freeSpinsEvery: base.triggers ? base.spins / base.triggers : null, // paid spins per trigger
    baseHitRate: base.hits / base.spins,
    averageFeature: features.average, // in bets
    sample: { baseSpins: BASE_SPINS, features: FEATURES },
    seconds: (Date.now() - started) / 1000,
  });
});
