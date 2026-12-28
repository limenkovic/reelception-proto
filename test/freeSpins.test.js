'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { currentLevel, afterBaseSpin, afterFreeSpin } = require('../server/game/freeSpins');

const state = (counters, over = {}) => ({ counters, multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, ...over });

test('base game: fewer than 3 scatters does nothing', () => {
  for (const count of [0, 1, 2]) {
    assert.deepEqual(afterBaseSpin(count, 100), { freeSpins: null, feature: null });
  }
});

test('base game: 3, 4, 5 scatters start level 1 with 10, 12, 15 spins', () => {
  for (const [count, spins] of [[3, 10], [4, 12], [5, 15]]) {
    const { freeSpins, feature } = afterBaseSpin(count, 100);
    assert.deepEqual(freeSpins, { counters: [spins], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, triggerWin: 0 });
    assert.deepEqual(feature, { type: 'trigger', level: 1, awarded: spins });
    assert.equal(currentLevel(freeSpins), 1);
  }
});

test('free spin: uses one spin of the current level and adds the win', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 7], { totalWin: 40 }), 0, 25);
  assert.deepEqual(freeSpins, state([4, 6], { totalWin: 65 }));
  assert.equal(feature, null);
});

test('free spin: 1 scatter does nothing', () => {
  assert.deepEqual(afterFreeSpin(state([5]), 1, 0).freeSpins.counters, [4]);
});

test('level 1: 2 scatters add 1 spin', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4]), 2, 0);
  assert.deepEqual(freeSpins.counters, [4]);
  assert.deepEqual(feature, { type: 'retrigger', level: 1, awarded: 1, added: [1] });
});

test('level 2: 2 scatters add 1 spin there and 3 spins to level 1', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 5]), 2, 0);
  assert.deepEqual(freeSpins.counters, [7, 5]);
  assert.deepEqual(feature, { type: 'retrigger', level: 2, awarded: 1, added: [3, 1] });
});

test('level 3: 1 scatter adds 1 spin there, 3 to level 2 and 9 to level 1', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 7, 5]), 1, 0);
  assert.deepEqual(freeSpins.counters, [13, 10, 5]);
  assert.deepEqual(feature, { type: 'retrigger', level: 3, awarded: 1, added: [9, 3, 1] });
});

test('a single scatter does nothing on levels 1 and 2', () => {
  assert.equal(afterFreeSpin(state([4]), 1, 0).feature, null);
  assert.equal(afterFreeSpin(state([4, 5]), 1, 0).feature, null);
});

test('level 1 -> 2: 3, 4, 5 scatters give 6, 8, 10 spins and pause level 1', () => {
  for (const [count, spins] of [[3, 6], [4, 8], [5, 10]]) {
    const { freeSpins, feature } = afterFreeSpin(state([5]), count, 0);
    assert.deepEqual(freeSpins.counters, [4, spins]);
    assert.deepEqual(feature, { type: 'levelUp', level: 2, awarded: spins });
  }
});

test('level 2 -> 3: 3 scatters give 4 spins, the only way into level 3', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 8]), 3, 0);
  assert.deepEqual(freeSpins.counters, [4, 7, 4]);
  assert.deepEqual(feature, { type: 'levelUp', level: 3, awarded: 4 });
  assert.deepEqual(config.FREE_SPINS.awards[3], { 3: 4 });
});

test('when a level runs out the game returns to the level below where it left off', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 7, 1], { totalWin: 10 }), 0, 5);
  assert.deepEqual(freeSpins, state([4, 7], { totalWin: 15 }));
  assert.deepEqual(feature, { type: 'levelDown', level: 2, remaining: 7 });
});

test('a paused level with no spins left is skipped on the way down', () => {
  // Level 2 was entered on the last spin of level 1.
  const up = afterFreeSpin(state([1]), 3, 0);
  assert.deepEqual(up.freeSpins.counters, [0, 6]);
  const down = afterFreeSpin(state([0, 1], { totalWin: 300 }), 0, 50);
  assert.equal(down.freeSpins, null);
  assert.deepEqual(down.feature, { type: 'end', level: 2, totalWin: 350 });

  const skip = afterFreeSpin(state([3, 0, 1]), 0, 0);
  assert.deepEqual(skip.freeSpins.counters, [3]);
  assert.deepEqual(skip.feature, { type: 'levelDown', level: 1, remaining: 3 });
});

test('the last spin of level 1 ends the feature and reports the total', () => {
  const { freeSpins, feature } = afterFreeSpin(state([1], { totalWin: 300 }), 0, 50);
  assert.equal(freeSpins, null);
  assert.deepEqual(feature, { type: 'end', level: 1, totalWin: 350 });
});

test('scatters on the last spin of a level keep that level going', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 1]), 2, 0);
  assert.deepEqual(freeSpins.counters, [7, 1]);
  assert.equal(feature.type, 'retrigger');
});

test('a retrigger on the last level 3 spin revives a level below that had run out', () => {
  const { freeSpins, feature } = afterFreeSpin(state([0, 0, 1]), 1, 0);
  assert.deepEqual(freeSpins.counters, [9, 3, 1]);
  assert.equal(feature.type, 'retrigger');
});

test('scatter reels: all five on base and level 1, reels 1 3 5 on level 2, reel 3 on level 3', () => {
  const has = (strip) => strip.includes(config.SCATTER);
  for (const level of [0, 1]) assert.ok(config.stripsFor(level).every(has));
  assert.deepEqual(config.stripsFor(2).map(has), [true, false, true, false, true]);
  assert.deepEqual(config.stripsFor(3).map(has), [false, false, true, false, false]);
});

test('multiplier symbols are on the level 1 and level 2 reels, never in the base game', () => {
  const has = (level) => config.stripsFor(level).some((strip) => strip.includes(config.MULTIPLIER));
  assert.ok(has(1));
  assert.ok(has(2));
  assert.ok(!has(0));
});
