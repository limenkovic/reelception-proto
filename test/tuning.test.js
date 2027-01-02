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

test('multiplier weights are applied per level; a weight of 0 drops the value', () => {
  const before = tuning.liveParams();
  const params = JSON.parse(JSON.stringify(before));
  params.multipliers[2] = { ...Object.fromEntries(tuning.MULTIPLIER_ROWS.map((v) => [v, 0])), 5: 7, 50: 1 };
  tuning.push(tuning.cleanParams(params));
  assert.deepEqual(config.MULTIPLIER_VALUES[2], [[5, 7], [50, 1]]);
  assert.deepEqual(config.MULTIPLIER_VALUES[1], Object.entries(before.multipliers[1]).filter(([, w]) => w > 0).map(([v, w]) => [Number(v), w]));
  params.multipliers[3] = Object.fromEntries(tuning.MULTIPLIER_ROWS.map((v) => [v, 0]));
  assert.equal(tuning.cleanParams(params), null); // a level needs a value
  const { multipliers, ...old } = before;
  assert.deepEqual(tuning.cleanParams(old).multipliers, tuning.liveParams().multipliers); // older saved sets
  tuning.push(before);
  assert.deepEqual(tuning.liveParams().multipliers, before.multipliers);
});

test('free spins reel sets: weights per level, counts and the chance of the R are applied', () => {
  const before = tuning.liveParams();
  const old = config.FS_REELS.map((set) => config.REEL_SETS[set.id].map((strip) => strip.slice()));
  const params = JSON.parse(JSON.stringify(before));
  for (const set of params.fsReels) set.weights = { 1: 0, 2: 0, 3: 0 };
  params.fsReels[0].weights = { 1: 1, 2: 0, 3: 3 };
  params.fsReels[2].weights = { 1: 1, 2: 5, 3: 1 };
  params.fsReels[0].opens = { 1: 1250, 2: 0, 3: 40 };
  params.fsReels[0].counts[0].CASH = 2;
  tuning.push(tuning.cleanParams(params));
  assert.equal(config.fsReels(1)[0].chance, 0.5);
  assert.equal(config.fsReels(2)[2].chance, 1);
  assert.equal(config.fsReels(3)[0].chance, 0.75);
  assert.deepEqual(config.fsReels(1).map((set) => set.rChance), [0.125, ...before.fsReels.slice(1).map((set) => set.opens[1] / 10000)]);
  assert.equal(config.fsReels(3)[0].rChance, 0.004);
  assert.equal(config.REEL_SETS.fsBase[0].filter((s) => s === 'CASH').length, 2);
  const bad = JSON.parse(JSON.stringify(params));
  bad.fsReels[1].opens[1] = 10001;
  assert.equal(tuning.cleanParams(bad), null); // spins in 10,000
  bad.fsReels[1].opens[1] = 0;
  for (const set of bad.fsReels) set.weights[2] = 0;
  assert.equal(tuning.cleanParams(bad), null); // every level needs a set
  const { fsReels, ...older } = before;
  assert.deepEqual(tuning.cleanParams(older).fsReels.map((s) => s.weights), params.fsReels.map((s) => s.weights)); // older saved sets take the live ones
  config.FS_REELS.forEach((set, i) => {
    Object.assign(set.weights, before.fsReels[i].weights);
    Object.assign(set.opens, before.fsReels[i].opens);
    old[i].forEach((strip, reel) => config.REEL_SETS[set.id][reel].splice(0, config.REEL_SETS[set.id][reel].length, ...strip));
  });
  assert.deepEqual(tuning.liveParams().fsReels, before.fsReels);
});

test('the R lands on reel 5 about as often as its weight says; on level 3 it adds a spin', () => {
  const freeSpins = require('../server/game/freeSpins');
  const { seededRng } = require('../scripts/lib/math');
  const before = config.FS_REELS.map((set) => ({ ...set.opens }));
  for (const set of config.FS_REELS) Object.assign(set.opens, { 1: 2500, 2: 2500, 3: 0 });
  const rng = seededRng(5);
  const run = () => {
    const seen = { 1: 0, 2: 0, 3: 0 };
    const spins = { 1: 0, 2: 0, 3: 0 };
    let respins = 0;
    for (let i = 0; i < 3000; i++) {
      let state = freeSpins.afterBaseSpin(3, 100, 0).freeSpins;
      while (state) {
        const spin = freeSpins.playFreeSpin(state, rng);
        spins[spin.level]++;
        respins += spin.respins;
        const at = spin.grid.flatMap((column, reel) => column.map((s) => (config.SCATTERS.includes(s) ? reel : -1))).filter((reel) => reel >= 0);
        assert.ok(at.every((reel) => reel === config.REELS - 1));
        if (at.length) seen[spin.level]++;
        if (spin.level !== 3) assert.equal(spin.respins, 0);
        state = spin.freeSpins;
      }
    }
    return { seen, spins, respins };
  };
  const a = run();
  assert.ok(Math.abs(a.seen[1] / a.spins[1] - 0.25) < 0.02, String(a.seen[1] / a.spins[1]));
  assert.ok(a.seen[2] > 0 && a.seen[2] / a.spins[2] <= 0.27);
  assert.equal(a.seen[3], 0);
  assert.equal(a.respins, 0);
  // With the respin R on, level 3 gets more spins per opening than the one it starts with.
  for (const set of config.FS_REELS) set.opens[3] = 5000;
  const b = run();
  assert.ok(b.seen[3] > 0 && b.respins > 0);
  assert.ok(b.spins[3] / b.seen[2] > a.spins[3] / a.seen[2]);
  config.FS_REELS.forEach((set, i) => Object.assign(set.opens, before[i]));
});
