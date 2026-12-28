'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { afterBaseSpin, playFreeSpin } = require('../server/game/freeSpins');
const { seededRng } = require('../scripts/lib/math');

// Plays a whole bought feature and reports on which spin of the level below each
// level was first reached, and how many spins that level below was awarded.
function playBought(guarantee, seed) {
  const rng = seededRng(seed);
  let state = afterBaseSpin(3, 100, 0, guarantee, rng).freeSpins;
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

test('buy bonus option 2: level 2 is always reached within the first half of level 1', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { first, awarded } = playBought([2], seed);
    assert.ok(first[2] >= 1 && first[2] <= Math.floor(awarded[1] / 2), `seed ${seed}: level 2 on spin ${first[2]} of ${awarded[1]}`);
  }
});

test('buy bonus option 3: level 3 is also always reached, within the first half of level 2', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { first, awarded } = playBought([2, 3], seed);
    assert.ok(first[2] >= 1 && first[2] <= Math.floor(awarded[1] / 2), `seed ${seed}: level 2 on spin ${first[2]}`);
    assert.ok(first[3] >= 1 && first[3] <= Math.floor(awarded[2] / 2), `seed ${seed}: level 3 on spin ${first[3]} of ${awarded[2]}`);
  }
});

test('buy bonus option 1 and ordinary triggers carry no guarantee', () => {
  assert.equal(afterBaseSpin(3, 100, 0, []).freeSpins.guarantee, undefined);
  assert.equal(afterBaseSpin(3, 100).freeSpins.deadline, undefined);
});
