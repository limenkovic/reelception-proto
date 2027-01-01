'use strict';

// Child process of the tuning screen (server/tuning.js): receives a parameter set,
// applies it to this process only, simulates the base game and the free spins
// separately, and sends the stats back.

const config = require('../server/game/config');
const tuning = require('../server/tuning');
const math = require('./lib/math');

const BASE_SPINS = 1000000;
const FEATURES = 100000;

process.once('message', (params) => {
  const started = Date.now();
  tuning.applyTo(params);
  const base = math.simulateBase(BASE_SPINS, 1);
  const features = math.simulateFeatures(FEATURES, 1);
  const triggerChance = base.triggers / base.spins;
  const baseRtp = base.average;
  const fsRtp = features.average * triggerChance;
  process.send({
    rtp: { total: baseRtp + fsRtp, base: baseRtp, freeSpins: fsRtp },
    freeSpinsEvery: base.triggers ? base.spins / base.triggers : null, // paid spins per trigger
    baseHitRate: base.hits / base.spins,
    // Winning base game spins by the size of the whole win (all lines), in bets:
    // [{ from, to, spins }], from exclusive, to inclusive (null = no upper end).
    baseWins: base.winBuckets.map((count, i) => ({ from: i ? math.WIN_EDGES[i - 1] : 0, to: i < math.WIN_EDGES.length ? math.WIN_EDGES[i] : null, spins: count })),
    // Base game line wins per symbol and length: { symbol: { 3|4|5: { hitRate, rtp } } },
    // hitRate in line wins per spin, rtp as a share of the bet.
    baseSymbols: Object.fromEntries(Object.keys(config.PAYTABLE).map((symbol) => [symbol, Object.fromEntries([3, 4, 5].map((count) => {
      const cell = (base.bySymbol[symbol] || {})[count] || { hits: 0, win: 0 };
      return [count, { hitRate: cell.hits / base.spins, rtp: cell.win / base.spins }];
    }))])),
    averageFeature: features.average, // in bets
    sample: { baseSpins: BASE_SPINS, features: FEATURES },
    seconds: (Date.now() - started) / 1000,
  });
});
