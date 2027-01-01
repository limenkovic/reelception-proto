'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const mathVersions = require('../server/game/mathVersions');
const { playFreeSpin } = require('../server/game/freeSpins');

const state = (counters, math, over = {}) => ({ counters, multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math, ...over });
const has = (symbol) => (strip) => strip.includes(symbol);

test('math versions: the custom version is the default, an unknown id is refused', () => {
  assert.equal(mathVersions.current().id, 'custom');
  assert.equal(mathVersions.select('nope'), null);
  assert.equal(mathVersions.current().id, 'custom');
  assert.deepEqual(mathVersions.list().map((v) => v.id), ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'custom', 'v11', 'v10']);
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

test('freeze versions: gold adds 3 to the current level, diamond and emerald open their level and freeze', () => {
  const { afterFreeSpin } = require('../server/game/freeSpins');
  const base = { counters: [5, 2], multiplier: 7, stickyWilds: [[0, 0]], totalWin: 0, bet: 100, math: 'v5' };
  assert.deepEqual(afterFreeSpin(base, 1, 0, ['GOLD']).freeSpins.counters, [5, 4]);
  assert.deepEqual(afterFreeSpin(base, 1, 0, ['DIAMOND']).freeSpins.counters, [5, 2]); // freezing again: +1 spin
  assert.equal(afterFreeSpin({ ...base, counters: [5, 2, 2] }, 1, 0, ['DIAMOND']).feature.type, 'freeze'); // on level 3: freeze only
  assert.deepEqual(afterFreeSpin(base, 1, 0, ['EMERALD']).freeSpins.counters, [5, 1, 3]);
  assert.deepEqual(afterFreeSpin({ ...base, counters: [5] }, 1, 0, ['DIAMOND']).freeSpins.counters, [4, 3]);
});

test('freeze versions: a level takes its freezes with it when it ends', () => {
  const { afterFreeSpin } = require('../server/game/freeSpins');
  const state = { counters: [5, 2, 1], multiplier: 7, stickyWilds: [[0, 0]], totalWin: 0, bet: 100, math: 'v5' };
  const back2 = afterFreeSpin(state, 0, 0, []).freeSpins; // level 3 ends: wilds go, multiplier stays
  assert.deepEqual([back2.counters, back2.multiplier, back2.stickyWilds], [[5, 2], 7, []]);
  const back1 = afterFreeSpin({ ...back2, counters: [5, 1] }, 0, 0, []).freeSpins;
  assert.deepEqual([back1.counters, back1.multiplier], [[5], 0]);
  const v6 = afterFreeSpin({ ...state, math: 'v6' }, 0, 0, []).freeSpins; // swapped: multiplier goes
  assert.deepEqual([v6.multiplier, v6.stickyWilds], [0, [[0, 0]]]);
});

test('freeze versions: a diamond freezes the feature from the board', () => {
  const { playFreeSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const board = (grid) => { grid.forEach((c) => c.fill('J')); grid[0][0] = 'WILD'; grid[1][1] = 'CASH'; grid[2][2] = 'WILD'; grid[4][0] = 'DIAMOND'; };
  const start = (math) => ({ counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math });
  const five = playFreeSpin(start('v5'), rng, board);
  assert.equal(five.gem.freeze, 'multipliers');
  assert.equal(five.freeSpins.multiplier, five.multipliers[0].value);
  assert.deepEqual(five.freeSpins.stickyWilds, []);
  assert.deepEqual(five.freeSpins.counters, [4, 3]);
  const six = playFreeSpin(start('v6'), rng, board);
  assert.deepEqual(six.freeSpins.stickyWilds, [[0, 0], [2, 2]]);
  assert.equal(six.freeSpins.multiplier, 0);
  // No freeze without a gem, even on the levels that have the feature.
  const plain = playFreeSpin({ ...start('v6'), counters: [5, 3] }, rng, (grid) => { board(grid); grid[4][0] = 'J'; });
  assert.deepEqual(plain.freeSpins.stickyWilds, []);
});

test('freeze versions: a gem with nothing to freeze does nothing', () => {
  const { playFreeSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const board = (grid) => { grid.forEach((c) => c.fill('J')); grid[0][0] = 'WILD'; grid[4][0] = 'DIAMOND'; };
  const state = { counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'v5' };
  const idle = playFreeSpin(state, rng, board); // v5: diamond wants multipliers, none in view
  assert.equal(idle.gem, null);
  assert.deepEqual(idle.freeSpins.counters, [4]);
  // v6: the only wild in view is sticky already
  const stuck = playFreeSpin({ ...state, math: 'v6', counters: [5, 2], stickyWilds: [[0, 0]] }, rng, board);
  assert.equal(stuck.gem, null);
  assert.deepEqual(stuck.freeSpins.counters, [5, 1]);
});

test('freeze versions: a bought guarantee lands a gem that has something to freeze', () => {
  const { playFreeSpin, afterBaseSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  for (const math of ['v5', 'v6']) {
    for (let i = 0; i < 200; i++) {
      let st = afterBaseSpin(3, 100, 0, [2], rng, math).freeSpins;
      let reached = false;
      while (st && !reached) { st = playFreeSpin(st, rng).freeSpins; reached = Boolean(st) && st.counters.length >= 2; if (st && st.counters.length === 1 && st.counters[0] === 0) break; }
      assert.ok(reached, `${math} level 2 reached`);
    }
  }
});

test('auto-freeze versions: emerald opens the next level, features freeze by themselves', () => {
  const { playFreeSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const board = (gem) => (grid) => { grid.forEach((c, i) => c.fill('JQKAJ'[i])); grid[0][0] = 'WILD'; grid[1][1] = 'CASH'; if (gem) grid[4][0] = gem; };
  const start = (counters) => ({ counters, multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'v7' });
  // Level 1: nothing freezes by itself; emerald opens level 2 and freezes multipliers.
  assert.equal(playFreeSpin(start([5]), rng, board()).freeSpins.multiplier, 0);
  const winning = (gem) => (grid) => { board(gem)(grid); grid[0][0] = 'J'; grid[1][0] = 'J'; grid[2][0] = 'J'; grid[3][2] = 'WILD'; };
  const up = playFreeSpin(start([5]), rng, winning('EMERALD'));
  assert.deepEqual(up.freeSpins.counters, [4, 3]);
  assert.equal(up.freeSpins.multiplier, up.multipliers[0].value);
  assert.deepEqual(up.freeSpins.stickyWilds, []);
  // Level 2: multipliers freeze by themselves; emerald opens level 3 and freezes wilds.
  const two = playFreeSpin(start([5, 3]), rng, winning());
  assert.equal(two.freeSpins.multiplier, two.multipliers[0].value);
  assert.equal(playFreeSpin(start([5, 3]), rng, board()).freeSpins.multiplier, 0); // no win: not collected
  assert.deepEqual(two.freeSpins.stickyWilds, []);
  const three = playFreeSpin(start([5, 3]), rng, board('EMERALD')).freeSpins;
  assert.deepEqual([three.counters, three.stickyWilds], [[5, 2, 3], [[0, 0]]]);
  // Level 3: both freeze by themselves; emerald does nothing more, gold adds spins.
  const top = playFreeSpin(start([5, 3, 3]), rng, winning('GOLD'));
  assert.deepEqual(top.freeSpins.stickyWilds, [[3, 2]]);
  assert.equal(top.freeSpins.multiplier, top.multipliers[0].value);
  assert.deepEqual(top.freeSpins.counters, [5, 3, 5]);
  // Version 8 swaps the features.
  assert.deepEqual(playFreeSpin({ ...start([5, 3]), math: 'v8' }, rng, board()).freeSpins.stickyWilds, [[0, 0]]);
  // No diamond anywhere, no emerald on level 3.
  const has = (s) => (strip) => strip.includes(s);
  for (const id of ['v7', 'v8']) {
    for (const level of [1, 2, 3]) {
      const strips = mathVersions.stripsFor(id, level);
      assert.ok(!strips.some(has('DIAMOND')) && strips[4].includes('GOLD'));
      assert.equal(strips[4].includes('EMERALD'), level < 3);
    }
  }
});

test('version 9: 10/15/20 spins; the emerald opens the next level and freezes both kinds once', () => {
  const { playFreeSpin, afterBaseSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  assert.deepEqual([3, 4, 5].map((n) => afterBaseSpin(n, 100, 0, [], rng, 'v9').freeSpins.counters[0]), [10, 15, 20]);
  const board = (gem, win) => (grid) => {
    grid.forEach((c, i) => c.fill('JQKAJ'[i])); grid[1][1] = 'CASH'; grid[3][2] = 'WILD';
    if (win) { grid[0][0] = 'J'; grid[1][0] = 'J'; grid[2][0] = 'J'; }
    if (gem) grid[4][0] = gem;
  };
  const start = { counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'v9' };
  // No win: only the wild freezes.
  const dry = playFreeSpin(start, rng, board('EMERALD', false)).freeSpins;
  assert.deepEqual([dry.counters, dry.multiplier, dry.stickyWilds], [[4, 5], 0, [[3, 2]]]);
  const up = playFreeSpin(start, rng, board('EMERALD', true));
  const two = up.freeSpins;
  assert.deepEqual([two.counters, two.multiplier, two.stickyWilds], [[4, 5], up.multipliers[0].value, [[3, 2]]]);
  // Nothing freezes by itself on level 2.
  const idle = playFreeSpin(two, rng, (grid) => { board(null, true)(grid); grid[0][2] = 'WILD'; }).freeSpins;
  assert.deepEqual([idle.multiplier, idle.stickyWilds], [two.multiplier, [[3, 2]]]);
  // Emerald on level 2: level 3 with 3 spins, freezing more.
  const top = playFreeSpin(two, rng, (grid) => { board('EMERALD', true)(grid); grid[0][2] = 'WILD'; });
  const three = top.freeSpins;
  assert.deepEqual(three.counters, [4, 4, 3]);
  assert.deepEqual(three.stickyWilds, [[3, 2], [0, 2]]);
  assert.equal(three.multiplier, two.multiplier + top.multipliers[0].value);
  // Level 3 ends: its freezes go, level 2's stay.
  const { afterFreeSpin } = require('../server/game/freeSpins');
  const back = afterFreeSpin({ ...three, counters: [4, 4, 1] }, 0, 0, []).freeSpins;
  assert.deepEqual([back.counters, back.multiplier, back.stickyWilds], [[4, 4], two.multiplier, [[3, 2]]]);
  const home = afterFreeSpin({ ...back, counters: [4, 1] }, 0, 0, []).freeSpins;
  assert.deepEqual([home.counters, home.multiplier, home.stickyWilds], [[4], 0, []]);
  // Reels: emerald only, on levels 1 and 2.
  for (const level of [1, 2, 3]) {
    const reel = mathVersions.stripsFor('v9', level)[4];
    assert.ok(!reel.includes('GOLD') && !reel.includes('DIAMOND'));
    assert.equal(reel.includes('EMERALD'), level < 3);
  }
});

test('version 10: the emerald freezes wilds upward; levels 2 and 3 collect a multiplier that is kept', () => {
  const { playFreeSpin, afterFreeSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const board = (gem, win = true) => (grid) => {
    grid.forEach((c, i) => c.fill('JQKAJ'[i])); grid[1][1] = 'CASH'; grid[3][2] = 'WILD';
    if (win) { grid[0][0] = 'J'; grid[1][0] = 'J'; grid[2][0] = 'J'; }
    if (gem) grid[4][0] = gem;
  };
  const start = { counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'v10' };
  // Level 1 collects nothing; the emerald freezes the wild only.
  assert.equal(playFreeSpin(start, rng, board()).freeSpins.multiplier, 0);
  const two = playFreeSpin(start, rng, board('EMERALD')).freeSpins;
  assert.deepEqual([two.counters, two.multiplier, two.stickyWilds], [[4, 5], 0, [[3, 2]]]);
  // Level 2: a winning spin collects, a losing one does not.
  const won = playFreeSpin(two, rng, board());
  const value = won.multipliers[0].value;
  assert.equal(won.freeSpins.multiplier, value);
  assert.equal(playFreeSpin(won.freeSpins, rng, board(null, false)).freeSpins.multiplier, value);
  // Level 3 carries on from it.
  const up = playFreeSpin(won.freeSpins, rng, (grid) => { board('EMERALD')(grid); grid[0][2] = 'WILD'; });
  const three = up.freeSpins;
  const total = value + up.multipliers[0].value;
  assert.deepEqual([three.counters.length, three.multiplier, three.stickyWilds], [3, total, [[3, 2], [0, 2]]]);
  // Back down: each level takes its wilds, the multiplier stays, also on level 1.
  const back = afterFreeSpin({ ...three, counters: [4, 2, 1] }, 0, 0, []).freeSpins;
  assert.deepEqual([back.multiplier, back.stickyWilds], [total, [[3, 2]]]);
  const home = afterFreeSpin({ ...back, counters: [4, 1] }, 0, 0, []).freeSpins;
  assert.deepEqual([home.multiplier, home.stickyWilds], [total, []]);
  const last = playFreeSpin(home, rng, board());
  assert.equal(last.multiplier.applied, total + last.multipliers[0].value);
  assert.equal(last.freeSpins.multiplier, total); // level 1 does not collect
});

test('version 10 buy bonus: buys exactly 3, 4 or 5 scatters, no guaranteed level', () => {
  const { triggerRound, afterBaseSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const options = mathVersions.buyBonus('v10');
  assert.deepEqual(options.map((o) => o.scatters), [3, 4, 5]);
  assert.ok(options.every((o) => o.guarantee.length === 0));
  [10, 15, 20].forEach((spins, i) => {
    const round = triggerRound(100, rng, 'v10', options[i].scatters);
    assert.equal(round.scatters.count, options[i].scatters);
    const state = afterBaseSpin(round.scatters.count, 100, round.totalWin, options[i].guarantee, rng, 'v10').freeSpins;
    assert.deepEqual(state.counters, [spins]);
    assert.equal(state.guarantee, undefined);
  });
  assert.equal(mathVersions.buyBonus('v1')[1].guarantee.length, 1); // other versions keep theirs
});

test('version 11: level 2 sticks and collects while it lasts, level 3 locks for good', () => {
  const { playFreeSpin, afterBaseSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  assert.deepEqual([3, 4, 5].map((n) => afterBaseSpin(n, 100, 0, [], rng, 'v11').freeSpins.counters[0]), [9, 12, 15]);
  assert.deepEqual(mathVersions.buyBonus('v11').map((o) => o.scatters), [3, 4, 5]);
  // Rows: 0 holds a winning J J J when `win`; extras are [reel, row, symbol].
  const board = (win, ...extras) => (grid) => {
    grid.forEach((c, i) => c.fill('JQKAJ'[i]));
    if (win) { grid[1][0] = 'J'; grid[2][0] = 'J'; }
    for (const [reel, row, symbol] of extras) grid[reel][row] = symbol;
  };
  const start = { counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'v11' };
  // Level 1: nothing sticks; the emerald always acts and carries the wilds in view.
  assert.deepEqual(playFreeSpin(start, rng, board(true, [3, 2, 'WILD'], [1, 2, 'CASH'])).freeSpins.stickyWilds, []);
  assert.deepEqual(playFreeSpin(start, rng, board(false, [4, 0, 'EMERALD'])).freeSpins.counters, [4, 3]);
  const two = playFreeSpin(start, rng, board(false, [3, 2, 'WILD'], [4, 0, 'EMERALD'])).freeSpins;
  assert.deepEqual([two.counters, two.stickyWilds, two.multiplier], [[4, 3], [[3, 2]], 0]);
  // Level 2: a wild sticks; a multiplier is collected only on a win.
  const lost = playFreeSpin(two, rng, board(false, [0, 2, 'WILD'], [1, 2, 'CASH'])).freeSpins;
  assert.deepEqual([lost.stickyWilds, lost.multiplier], [[[3, 2], [0, 2]], 0]);
  const won = playFreeSpin(lost, rng, board(true, [1, 2, 'CASH']));
  const collected = won.multipliers[0].value;
  assert.equal(won.freeSpins.multiplier, collected);
  // Level 3: one spin with level 2's wilds and multiplier; what lands is locked.
  const three = playFreeSpin({ ...won.freeSpins, counters: [4, 2] }, rng, board(false, [4, 0, 'EMERALD'])).freeSpins;
  assert.deepEqual([three.counters, three.multiplier, three.stickyWilds.length], [[4, 1, 1], collected, 2]);
  const top = playFreeSpin(three, rng, board(true, [2, 1, 'WILD'], [1, 2, 'CASH']));
  const lockedValue = top.multipliers[0].value;
  assert.equal(top.multiplier.applied, collected + lockedValue);
  const back2 = top.freeSpins; // level 3 over, level 2 goes on
  assert.deepEqual([back2.counters, back2.multiplier, back2.lockedCash], [[4, 1], collected, [[1, 2, lockedValue]]]);
  assert.deepEqual(back2.stickyWilds, [[3, 2], [0, 2], [2, 1]]);
  // The locked multiplier holds its cell and value, and is not collected again.
  const again = playFreeSpin(back2, rng, board(true));
  assert.deepEqual(again.multipliers, [{ reel: 1, row: 2, value: lockedValue, locked: true }]);
  // Level 2 over: its wilds and multiplier go, the locked wild and multiplier stay on level 1.
  const home = again.freeSpins;
  assert.deepEqual([home.counters, home.multiplier, home.stickyWilds, home.lockedCash], [[4], 0, [[2, 1]], [[1, 2, lockedValue]]]);
  const last = playFreeSpin(home, rng, board(true));
  assert.equal(last.multiplier.applied, lockedValue);
  assert.equal(last.grid[2][1], 'WILD');
});

test('custom version: the mechanics choices decide what the gems and levels do', () => {
  const { playFreeSpin, afterBaseSpin, afterFreeSpin } = require('../server/game/freeSpins');
  const rng = (n) => Math.floor(Math.random() * n);
  const board = (win, ...extras) => (grid) => {
    grid.forEach((c, i) => c.fill('JQKAJ'[i]));
    if (win) { grid[1][0] = 'J'; grid[2][0] = 'J'; }
    for (const [reel, row, symbol] of extras) grid[reel][row] = symbol;
  };
  const start = { counters: [5], multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, math: 'custom' };
  const set = (choices) => mathVersions.setMechanics({ spins: { base: { 3: 8, 4: 11, 5: 14 }, gold: 2, diamond: 4, diamondLevel2: 2, emerald: 2 }, ...choices });
  try {
    set({});
    assert.deepEqual([3, 4, 5].map((n) => afterBaseSpin(n, 100, 0, [], rng, 'custom').freeSpins.counters[0]), [8, 11, 14]);
    assert.deepEqual(mathVersions.buyBonus('custom').map((o) => o.text), ['Starts free spins with 8 spins.', 'Starts free spins with 11 spins.', 'Starts free spins with 14 spins.']);
    // Reel 5: diamond on level 1, emerald on level 2, gold and a second diamond by choice.
    const gems = (level) => ['GOLD', 'DIAMOND', 'EMERALD'].filter((g) => mathVersions.stripsFor('custom', level)[4].includes(g));
    assert.deepEqual([gems(1), gems(2), gems(3)], [['DIAMOND'], ['EMERALD'], []]);
    set({ goldL1: true, goldL2: true, goldL3: true, diamondL2: 'spins' });
    assert.deepEqual([gems(1), gems(2), gems(3)], [['GOLD', 'DIAMOND'], ['GOLD', 'DIAMOND', 'EMERALD'], ['GOLD']]);
    assert.deepEqual(playFreeSpin(start, rng, board(false, [4, 0, 'GOLD'])).freeSpins.counters, [6]);
    assert.deepEqual(playFreeSpin({ ...start, counters: [5, 3] }, rng, board(false, [4, 0, 'DIAMOND'])).freeSpins.counters, [5, 4]);

    // Diamond carries wilds only, and needs one.
    set({ diamondCarries: 'wilds', diamondNeedsFeature: true, l2StickyWilds: false, l2Persist: false });
    assert.deepEqual(playFreeSpin(start, rng, board(true, [1, 2, 'CASH'], [4, 0, 'DIAMOND'])).freeSpins.counters, [4]);
    const two = playFreeSpin(start, rng, board(true, [1, 2, 'CASH'], [3, 2, 'WILD'], [4, 0, 'DIAMOND'])).freeSpins;
    assert.deepEqual([two.counters, two.stickyWilds, two.multiplier], [[4, 4], [[3, 2]], 0]);
    // Level 2 collects nothing by itself here...
    const idle = playFreeSpin(two, rng, board(true, [1, 2, 'CASH'], [0, 2, 'WILD'])).freeSpins;
    assert.deepEqual([idle.stickyWilds, idle.multiplier], [[[3, 2]], 0]);
    // ...and does with the choices on.
    set({ l2StickyWilds: true, l2Persist: true, emeraldCarries: 'none' });
    const busy = playFreeSpin(two, rng, board(true, [1, 2, 'CASH'], [0, 2, 'WILD']));
    assert.deepEqual([busy.freeSpins.stickyWilds, busy.freeSpins.multiplier], [[[3, 2], [0, 2]], busy.multipliers[0].value]);
    assert.equal(playFreeSpin(two, rng, board(false, [1, 2, 'CASH'])).freeSpins.multiplier, 0); // no win, no multiplier

    // Emerald carries both into level 3; what level 3 holds goes or stays as chosen.
    const built = { ...two, counters: [4, 1, 1], multiplier: 9, stickyWilds: [[3, 2], [0, 0]], frozen: { 2: { multiplier: 4, wilds: [[3, 2]] }, 3: { multiplier: 5, wilds: [[0, 0]] } } };
    const after = (choices, counters) => { set(choices); const s = afterFreeSpin({ ...built, counters }, 0, 0, []).freeSpins; return [s.counters, s.multiplier, s.stickyWilds]; };
    assert.deepEqual(after({ keepL3: 'no' }, [4, 2, 1]), [[4, 2], 4, [[3, 2]]]);
    assert.deepEqual(after({ keepL3: 'lvl2' }, [4, 2, 1]), [[4, 2], 9, [[3, 2], [0, 0]]]);
    assert.deepEqual(after({ keepL3: 'lvl2', keepL2: false }, [4, 0, 1]), [[4], 0, []]);
    assert.deepEqual(after({ keepL3: 'both', keepL2: false }, [4, 0, 1]), [[4], 5, [[0, 0]]]);
    assert.deepEqual(after({ keepL3: 'no', keepL2: true }, [4, 0, 1]), [[4], 4, [[3, 2]]]);
    set({ emeraldCarries: 'both', l2StickyWilds: false, l2Persist: false });
    const up = playFreeSpin(two, rng, board(true, [1, 2, 'CASH'], [0, 2, 'WILD'], [4, 0, 'EMERALD']));
    assert.deepEqual(up.freeSpins.counters, [4, 3, 2]);
    assert.deepEqual(up.freeSpins.frozen[3], { multiplier: up.multipliers[0].value, wilds: [[0, 2]] });
  } finally {
    mathVersions.setMechanics();
  }
});
