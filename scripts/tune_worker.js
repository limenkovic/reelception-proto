'use strict';

// Child process of the tuning screen (server/tuning.js): receives a parameter set,
// applies it to this process only, simulates the base game and the free spins
// separately, and sends the stats back.

const config = require('../server/game/config');
const tuning = require('../server/tuning');
const math = require('./lib/math');

const BASE_SPINS = 1000000;
const FEATURES = 100000;

// Scatters in the base game: anticipations and the gaps between features. triggerAt
// lists the spins that started a feature and chance is the exact trigger chance per
// spin; the page counts features per chunk of spins from these, for any chunk size.
function scatterStats(base) {
  const gaps = base.gaps; // sorted
  const chance = math.triggerGaps().chance;
  const at = (x) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(x * gaps.length))] : null);
  return {
    features: base.triggers,
    anticipations: base.anticipations,
    anticipationHits: base.anticipationHits, // anticipations that ended in a trigger
    meanGap: base.triggers ? base.spins / base.triggers : null,
    idealGap: 1 / chance,
    medianGap: at(0.5),
    gap90: at(0.9),
    longestGap: gaps.length ? gaps[gaps.length - 1] : null,
    triggerAt: base.triggerAt,
    chance,
  };
}

process.once('message', (params) => {
  const started = Date.now();
  tuning.applyTo(params);
  const base = math.simulateBase(BASE_SPINS, 1);
  const features = math.simulateFeatures(FEATURES, 1);
  const triggerChance = base.triggers / base.spins;
  const baseRtp = base.average;
  const fsRtp = features.average * triggerChance;
  // Standard deviation of one paid round (the spin plus the free spins it starts), in
  // bets. Round win = base win + (feature win, when one starts), so its second moment
  // is E[base^2] + 2 x chance x E[base] x E[feature] + chance x E[feature^2]; the base
  // win of a triggering spin is taken as an average one.
  const second = base.winSq / base.spins + 2 * triggerChance * base.average * features.average + triggerChance * (features.winSq / features.features);
  const sd = Math.sqrt(Math.max(0, second - (baseRtp + fsRtp) ** 2));
  process.send({
    sd,
    // Rough bands in common use for the deviation per spin; there is no official scale.
    volatility: sd < 5 ? 'Low' : sd < 10 ? 'Medium' : sd < 15 ? 'High' : 'Very high',
    rtp: { total: baseRtp + fsRtp, base: baseRtp, freeSpins: fsRtp },
    freeSpinsEvery: base.triggers ? base.spins / base.triggers : null, // paid spins per trigger
    baseHitRate: base.hits / base.spins,
    baseScatter: scatterStats(base),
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
