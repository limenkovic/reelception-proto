'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const tuning = require('../server/tuning');

test('a pushed parameter set changes the paytable and the spins awarded', () => {
  const before = tuning.liveParams();
  const params = JSON.parse(JSON.stringify(before));
  params.paytable.J[3] = 7;
  params.spins = { base: { 3: 8, 4: 11, 5: 14 }, level2: 4, level3: 2 };
  tuning.push(tuning.cleanParams(params));
  assert.equal(config.PAYTABLE.J[3], 7);
  assert.deepEqual(config.FREE_SPINS.awards, { 3: 8, 4: 11, 5: 14 });
  assert.deepEqual(config.FREE_SPINS.levelSpins, { 2: 4, 3: 2 });
  tuning.push(before);
  assert.deepEqual(tuning.liveParams(), before);
});

test('bad parameter sets are refused', () => {
  const params = tuning.liveParams();
  assert.equal(tuning.cleanParams({ ...params, spins: { ...params.spins, level2: 0 } }), null);
  assert.equal(tuning.cleanParams({ ...params, spins: { ...params.spins, level3: 2.5 } }), null);
});

test('base reels: new counts or a seed rebuild the strips, weights set how often each set is drawn', () => {
  const before = tuning.liveParams();
  const strips = config.REEL_SETS.base;
  const old = strips.map((strip) => strip.slice());
  const params = JSON.parse(JSON.stringify(before));
  // Unchanged counts and no seed: the strips stay as they are.
  tuning.push(tuning.cleanParams(params));
  assert.deepEqual(strips, old);
  params.baseReels[0].counts[0].WILD += 3;
  params.baseReels[0].weight = 3;
  params.baseReels[1].weight = 1;
  params.baseReels[2].weight = 0;
  tuning.push(tuning.cleanParams(params));
  assert.equal(config.REEL_SETS.base, strips); // rewritten in place
  assert.equal(strips[0].length, old[0].length + 3);
  assert.equal(config.baseReels()[1].chance, 0.25);
  assert.deepEqual(tuning.liveParams().baseReels[0].counts, params.baseReels[0].counts);
  // A seed alone shuffles: same symbols, another order.
  const shuffled = JSON.parse(JSON.stringify(before));
  shuffled.baseReels[0].seed = 777;
  tuning.push(tuning.cleanParams(shuffled));
  assert.deepEqual(strips[0].slice().sort(), old[0].slice().sort());
  assert.notDeepEqual(strips[0], old[0]);
  for (const strip of strips) {
    for (let stop = 0; stop < strip.length; stop++) {
      assert.ok([0, 1, 2].filter((row) => strip[(stop + row) % strip.length] === config.SCATTER).length <= 1);
    }
  }
  old.forEach((strip, reel) => strips[reel].splice(0, strips[reel].length, ...strip));
  before.baseReels.forEach((set, i) => { config.BASE_REELS[i].weight = set.weight; });
});

test('a set saved with only a paytable still loads, on the live spins and reels', () => {
  const params = tuning.cleanParams({ paytable: tuning.liveParams().paytable });
  assert.deepEqual(params.spins, tuning.liveParams().spins);
  assert.deepEqual(params.baseReels, tuning.liveParams().baseReels);
  const bad = tuning.liveParams();
  bad.baseReels[0].counts[0][config.SCATTER] = 60; // no room to space them
  assert.equal(tuning.cleanParams(bad), null);
});

test('the stacked reel set keeps its symbols in stacks when it is rebuilt', () => {
  const before = tuning.liveParams();
  const strips = config.REEL_SETS.baseStacked;
  const old = strips.map((strip) => strip.slice());
  const params = JSON.parse(JSON.stringify(before));
  params.baseReels[2].seed = 4242;
  tuning.push(tuning.cleanParams(params));
  for (const strip of strips) {
    // Runs of one symbol, read around the strip: most are exactly three long.
    const runs = [];
    strip.forEach((symbol, i) => { if (i && symbol === strip[i - 1]) runs[runs.length - 1]++; else runs.push(1); });
    assert.ok(runs.filter((n) => n === 3).length >= runs.length / 2, runs.join(','));
    for (let stop = 0; stop < strip.length; stop++) {
      assert.ok([0, 1, 2].filter((row) => strip[(stop + row) % strip.length] === config.SCATTER).length <= 1);
    }
  }
  old.forEach((strip, reel) => strips[reel].splice(0, strips[reel].length, ...strip));
});
