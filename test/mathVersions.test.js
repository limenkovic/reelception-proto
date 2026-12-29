'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const mathVersions = require('../server/game/mathVersions');
const { playFreeSpin } = require('../server/game/freeSpins');

const state = (counters, math, over = {}) => ({ counters, multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math, ...over });
const has = (symbol) => (strip) => strip.includes(symbol);

test('math versions: v1 is the default, an unknown id is refused', () => {
  assert.equal(mathVersions.current().id, 'v1');
  assert.equal(mathVersions.select('nope'), null);
  assert.equal(mathVersions.current().id, 'v1');
  assert.deepEqual(mathVersions.list().map((v) => v.id), ['v1', 'v2', 'v3', 'v4']);
});

test('math v2 swaps the mechanics of levels 2 and 3 and nothing else', () => {
  assert.deepEqual(mathVersions.rulesFor('v2', 1), mathVersions.rulesFor('v1', 1));
  assert.deepEqual(mathVersions.rulesFor('v2', 2), { ...mathVersions.rulesFor('v1', 3), wildChance: [6, 12, 12, 15, 15] });
  assert.deepEqual(mathVersions.rulesFor('v2', 3), mathVersions.rulesFor('v1', 2));
  assert.ok(mathVersions.rulesFor('v2', 2).stickyWilds);
  assert.ok(mathVersions.rulesFor('v2', 3).persistMultipliers);
  for (const level of [0, 1]) assert.equal(mathVersions.stripsFor('v2', level), mathVersions.stripsFor('v1', level));
});

test('math v2 reels: scatters stay where the level has them, multiplier symbols move to level 3', () => {
  const scatter = has(config.SCATTER);
  assert.deepEqual(mathVersions.stripsFor('v2', 2).map(scatter), [true, false, true, false, true]);
  assert.deepEqual(mathVersions.stripsFor('v2', 3).map(scatter), [false, false, true, false, false]);
  assert.ok(!mathVersions.stripsFor('v2', 2).some(has(config.MULTIPLIER)));
  assert.ok(!mathVersions.stripsFor('v2', 2).some(has(config.WILD)));
  assert.ok(mathVersions.stripsFor('v2', 3).some(has(config.MULTIPLIER)));
});

test('math v2: wilds stick on level 2 and not on level 3; a feature without a version plays as v1', () => {
  // Reel stops 0, then every wild roll comes up 0: a wild lands on every reel.
  const rngFor = () => { let stops = config.REELS; return () => (stops-- > 0 ? 0 : 0); };
  const onTwo = playFreeSpin(state([5, 5], 'v2'), rngFor());
  assert.equal(onTwo.newStickyWilds.length, config.REELS);
  assert.equal(onTwo.freeSpins.math, 'v2');
  assert.deepEqual(playFreeSpin(state([5, 5], 'v1'), rngFor()).newStickyWilds, []);
  assert.deepEqual(playFreeSpin(state([5, 5, 3], 'v2'), rngFor()).newStickyWilds, []);
  assert.ok(playFreeSpin(state([5, 5, 3]), rngFor()).newStickyWilds.length > 0);
});

// ---- Gem versions (v3, v4) ----
const { afterBaseSpin, afterFreeSpin } = require('../server/game/freeSpins');
const gemState = (counters, over = {}) => state(counters, 'v3', over);

test('gem versions: silver on all base reels; in free spins gems on reel 5 only, emerald only on levels 2 and 3', () => {
  for (const id of ['v3', 'v4']) {
    // Base game: as the other versions, with silver as the scatter on all five reels.
    const base = mathVersions.baseGame(id);
    assert.equal(base.need, 3);
    assert.equal(base.richChance, config.RICH_REELS.chance);
    for (const strips of [base.strips, base.richStrips]) {
      assert.ok(strips.every(has('SILVER')), `${id} silver on every base reel`);
      assert.ok(!strips.some(has('BONUS')));
    }
    for (const level of [1, 2, 3]) {
      const strips = mathVersions.stripsFor(id, level);
      assert.deepEqual(strips.map((strip) => strip.some((s) => config.SCATTERS.includes(s))), [false, false, false, false, true], `${id} level ${level}`);
      assert.ok(!strips[4].includes('BONUS') && !strips[4].includes('SILVER'));
      assert.ok(strips[4].includes('GOLD') && strips[4].includes('DIAMOND'));
      assert.equal(strips[4].includes('EMERALD'), level > 1, `${id} emerald on level ${level}`);
      // Never two gems in view at once.
      const gemAt = strips[4].map((s, i) => (config.SCATTERS.includes(s) ? i : -1)).filter((i) => i >= 0);
      gemAt.forEach((at, i) => {
        const next = gemAt[(i + 1) % gemAt.length];
        assert.ok((next - at + strips[4].length) % strips[4].length >= config.ROWS, `${id} level ${level}`);
      });
    }
  }
  assert.deepEqual(mathVersions.rulesFor('v3', 2), mathVersions.rulesFor('v1', 2));
  assert.deepEqual(mathVersions.rulesFor('v4', 2), mathVersions.rulesFor('v2', 2));
});

test('gem versions: three or more silver start level 1 with 10, 12 or 15 spins', () => {
  assert.equal(afterBaseSpin(2, 100, 0, [], undefined, 'v3').freeSpins, null);
  [[3, 10], [4, 12], [5, 15]].forEach(([scatters, spins]) => {
    const { freeSpins, feature } = afterBaseSpin(scatters, 100, 0, [], undefined, 'v3');
    assert.deepEqual(freeSpins.counters, [spins]);
    assert.equal(freeSpins.math, 'v3');
    assert.deepEqual(feature, { type: 'trigger', level: 1, awarded: spins });
  });
});

test('gem versions: gold adds 5 to level 1, diamond 3 to level 2, emerald 1 to level 3', () => {
  // Level 1: gold retriggers, diamond moves up, emerald (not on these reels) does nothing.
  let out = afterFreeSpin(gemState([4]), 1, 0, ['GOLD']);
  assert.deepEqual(out.freeSpins.counters, [8]);
  assert.deepEqual(out.feature, { type: 'retrigger', level: 1, awarded: 5, added: [5], gem: 'GOLD' });
  out = afterFreeSpin(gemState([4]), 1, 0, ['DIAMOND']);
  assert.deepEqual(out.freeSpins.counters, [3, 3]);
  assert.deepEqual(out.feature, { type: 'levelUp', level: 2, awarded: 3, gem: 'DIAMOND' });
  out = afterFreeSpin(gemState([4]), 1, 0, ['EMERALD']);
  assert.deepEqual(out.freeSpins.counters, [3]);
  assert.equal(out.feature, null);
  // Level 2: gold goes to the paused level 1, diamond retriggers, emerald moves up.
  out = afterFreeSpin(gemState([4, 2]), 1, 0, ['GOLD']);
  assert.deepEqual(out.freeSpins.counters, [9, 1]);
  assert.deepEqual(out.feature, { type: 'retrigger', level: 2, awarded: 0, added: [5, 0], gem: 'GOLD' });
  out = afterFreeSpin(gemState([4, 2]), 1, 0, ['DIAMOND']);
  assert.deepEqual(out.freeSpins.counters, [4, 4]);
  out = afterFreeSpin(gemState([4, 2]), 1, 0, ['EMERALD']);
  assert.deepEqual(out.freeSpins.counters, [4, 1, 1]);
  assert.deepEqual(out.feature, { type: 'levelUp', level: 3, awarded: 1, gem: 'EMERALD' });
  // Level 3: emerald retriggers; a diamond on the last spin keeps level 2 going.
  out = afterFreeSpin(gemState([4, 2, 1]), 1, 0, ['EMERALD']);
  assert.deepEqual(out.freeSpins.counters, [4, 2, 1]);
  out = afterFreeSpin(gemState([4, 0, 1]), 1, 0, ['DIAMOND']);
  assert.deepEqual(out.freeSpins.counters, [4, 3]);
  assert.equal(out.feature.type, 'levelDown');
});

test('gem versions: a bought guarantee lands the gem for the next level by the last spin', () => {
  const { seededRng } = require('../scripts/lib/math');
  for (const math of ['v3', 'v4']) {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = seededRng(seed);
      let st = afterBaseSpin(3, 100, 0, [2, 3], rng, math).freeSpins;
      const reached = new Set([1]);
      while (st) {
        const spin = playFreeSpin(st, rng);
        reached.add(spin.level);
        st = spin.freeSpins;
      }
      assert.ok(reached.has(2) && reached.has(3), `${math} seed ${seed}: reached ${[...reached]}`);
    }
  }
});
