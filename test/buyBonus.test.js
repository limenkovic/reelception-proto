'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { afterBaseSpin, playFreeSpin, guaranteeBoost } = require('../server/game/freeSpins');
const { seededRng } = require('../scripts/lib/math');

// Plays a whole bought feature and reports on which spin of the level below each
// level was first reached, and how many spins that level below was awarded.
function playBought(guarantee, seed, math = undefined) {
  const rng = seededRng(seed);
  let state = afterBaseSpin(3, 100, 0, guarantee, rng).freeSpins;
  state.math = math;
  const first = {};
  const playedOn = { 1: 0, 2: 0, 3: 0 };
  const awarded = { 1: state.counters[0] };
  while (state) {
    const spin = playFreeSpin(state, rng);
    playedOn[spin.level]++;
    if (spin.feature && spin.feature.type === 'levelUp' && !first[spin.feature.level]) {
      first[spin.feature.level] = playedOn[spin.level];
      awarded[spin.feature.level] = spin.feature.awarded;
    }
    state = spin.freeSpins;
  }
  return { first, awarded };
}

test('buy bonus: three options, each dearer than the one before', () => {
  assert.equal(config.BUY_BONUS.length, 3);
  assert.deepEqual(config.BUY_BONUS.map((o) => o.guarantee), [[], [2], [2, 3]]);
  assert.ok(config.BUY_BONUS[0].price < config.BUY_BONUS[1].price);
  assert.ok(config.BUY_BONUS[1].price < config.BUY_BONUS[2].price);
});

test('guarantee boost rises in a straight line from 0 on the first spin to 1 on the last', () => {
  assert.equal(guaranteeBoost(1, 10, false), 0);
  assert.equal(guaranteeBoost(10, 10, false), 1);
  assert.ok(Math.abs(guaranteeBoost(4, 10, false) - 1 / 3) < 1e-9);
  assert.equal(guaranteeBoost(14, 10, false), 1); // spins added by retriggers
  assert.equal(guaranteeBoost(2, 10, true), 1); // the level's last spin always forces
  assert.equal(guaranteeBoost(1, 1, false), 1);
});

test('buy bonus option 2: level 2 is always reached, by the last awarded spin of level 1 and not only early', () => {
  let late = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { first, awarded } = playBought([2], seed);
    assert.ok(first[2] >= 1 && first[2] <= awarded[1], `seed ${seed}: level 2 on spin ${first[2]} of ${awarded[1]}`);
    if (first[2] > awarded[1] / 2) late++;
  }
  assert.ok(late > 30, `only ${late} of 300 reached level 2 in the second half`);
});

test('buy bonus option 3: level 3 is also always reached, by the last awarded spin of level 2', () => {
  for (const math of ['v1', 'v2']) {
    for (let seed = 1; seed <= 300; seed++) {
      const { first, awarded } = playBought([2, 3], seed, math);
      assert.ok(first[2] >= 1 && first[2] <= awarded[1], `${math} seed ${seed}: level 2 on spin ${first[2]}`);
      assert.ok(first[3] >= 1 && first[3] <= awarded[2], `${math} seed ${seed}: level 3 on spin ${first[3]} of ${awarded[2]}`);
    }
  }
});

test('buy bonus option 1 and ordinary triggers carry no guarantee', () => {
  assert.equal(afterBaseSpin(3, 100, 0, []).freeSpins.guarantee, undefined);
  assert.equal(afterBaseSpin(3, 100).freeSpins.span, undefined);
});
