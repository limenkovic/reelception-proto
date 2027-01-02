'use strict';

// Child process of the tuning screen (server/tuning.js). Receives a parameter set and
// a share of the sample, applies the parameters to this process only, simulates the
// base game and the free spins separately, and sends the raw counts back. Several of
// these run side by side, each with its own seed; tuning.js adds their counts up.

const tuning = require('../server/tuning');
const math = require('./lib/math');

process.once('message', ({ params, baseSpins, features, seed }) => {
  tuning.applyTo(params);
  const base = math.simulateBase(baseSpins, seed);
  const feature = math.simulateFeatures(features, seed);
  process.send({
    base, // everything simulateBase counts
    features: { features: feature.features, win: feature.win, winSq: feature.winSq, winP4: feature.winP4, perLevel: feature.perLevel, byTop: feature.byTop, visits: feature.visits, paths: feature.paths, fineCounts: feature.fineCounts, fineSums: feature.fineSums, multBuckets: feature.multBuckets, multWinBuckets: feature.multWinBuckets, wildBuckets: feature.wildBuckets, wildWinBuckets: feature.wildWinBuckets, winBuckets: feature.winBuckets, winBucketSums: feature.winBucketSums },
    chance: math.triggerGaps().chance, // exact trigger chance per spin
  });
});
