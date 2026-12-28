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

test('base game: 3, 4, 5 scatters start level 1 with 15, 20, 25 spins', () => {
  for (const [count, spins] of [[3, 15], [4, 20], [5, 25]]) {
    const { freeSpins, feature } = afterBaseSpin(count, 100);
    assert.deepEqual(freeSpins, { counters: [spins], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100 });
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

test('free spin: 2 scatters add 2 spins to the current level only', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 5]), 2, 0);
  assert.deepEqual(freeSpins.counters, [4, 6]);
  assert.deepEqual(feature, { type: 'retrigger', level: 2, awarded: 2 });
});

test('level 1 -> 2: 3, 4, 5 scatters give 10, 15, 20 spins and pause level 1', () => {
  for (const [count, spins] of [[3, 10], [4, 15], [5, 20]]) {
    const { freeSpins, feature } = afterFreeSpin(state([5]), count, 0);
    assert.deepEqual(freeSpins.counters, [4, spins]);
    assert.deepEqual(feature, { type: 'levelUp', level: 2, awarded: spins });
  }
});

test('level 2 -> 3: 3, 4, 5 scatters give 5, 10, 15 spins', () => {
  for (const [count, spins] of [[3, 5], [4, 10], [5, 15]]) {
    const { freeSpins, feature } = afterFreeSpin(state([4, 8]), count, 0);
    assert.deepEqual(freeSpins.counters, [4, 7, spins]);
    assert.deepEqual(feature, { type: 'levelUp', level: 3, awarded: spins });
  }
});

test('level 3: 3 scatters stay on level 3 and count as a 2-spin retrigger', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 7, 5]), 3, 0);
  assert.deepEqual(freeSpins.counters, [4, 7, 6]);
  assert.equal(feature.type, 'retrigger');
});

test('when a level runs out the game returns to the level below where it left off', () => {
  const { freeSpins, feature } = afterFreeSpin(state([4, 7, 1], { totalWin: 10 }), 0, 5);
  assert.deepEqual(freeSpins, state([4, 7], { totalWin: 15 }));
  assert.deepEqual(feature, { type: 'levelDown', level: 2, remaining: 7 });
});

test('a paused level with no spins left is skipped on the way down', () => {
  // Level 2 was entered on the last spin of level 1.
  const up = afterFreeSpin(state([1]), 3, 0);
  assert.deepEqual(up.freeSpins.counters, [0, 10]);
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
  assert.deepEqual(freeSpins.counters, [4, 2]);
  assert.equal(feature.type, 'retrigger');
});

test('level 3 reels show scatters only on reels 1, 3 and 5; other levels use the base reels', () => {
  const has = (strip) => strip.includes(config.SCATTER);
  assert.deepEqual(config.stripsFor(3).map(has), [true, false, true, false, true]);
  for (const level of [0, 1, 2]) assert.ok(config.stripsFor(level).every(has));
});

test('multiplier symbols are on the free spins reels of every level', () => {
  for (const level of [1, 2, 3]) {
    assert.ok(config.stripsFor(level).some((strip) => strip.includes(config.MULTIPLIER)));
  }
});
