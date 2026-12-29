'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { playFreeSpin, drawMultiplier } = require('../server/game/freeSpins');

const P = config.PAYTABLE;
const LINE_BET = 10; // bet 100 over 10 lines

const state = (counters, over = {}) => ({ counters, multiplier: 0, stickyWilds: [], totalWin: 0, bet: 100, ...over });

// Grid with no wins, scatters, wilds or multipliers. Rows read top to bottom per reel.
const blank = () => [
  ['J', 'Q', 'K'],
  ['A', 'BOSS', 'SOLDIER'],
  ['Q', 'K', 'A'],
  ['BOSS', 'J', 'A'],
  ['K', 'A', 'Q'],
];

// Plays one free spin on a fixed grid. `values` are the multiplier values to draw, in
// reading order of the multiplier symbols (reel by reel, top to bottom).
function play(st, grid, values = []) {
  const weights = config.MULTIPLIER_VALUES;
  const queue = values.map((value) => {
    // Turn the wanted value into the rng number that draws it.
    let offset = 0;
    for (const [v, weight] of weights) {
      if (v === value) return offset;
      offset += weight;
    }
    throw new Error(`no such multiplier value ${value}`);
  });
  let stops = config.REELS;
  // On level 3 each reel then rolls for a wild: 99 means none lands.
  let wildRolls = st.counters.length === 3 ? config.REELS : 0;
  const rng = () => (stops-- > 0 ? 0 : wildRolls-- > 0 ? 99 : queue.shift());
  return playFreeSpin(st, rng, (g) => g.forEach((column, reel) => column.splice(0, 3, ...grid[reel])));
}

// Three kings on the middle row: pays P.K[3] x line bet on the middle line only.
function kingsWin() {
  const grid = blank();
  grid[0][1] = 'K';
  grid[1][1] = 'K';
  grid[2][1] = 'K';
  return grid;
}
const KINGS = P.K[3] * LINE_BET;

test('drawMultiplier only gives values from 2 to 100', () => {
  const total = config.MULTIPLIER_VALUES.reduce((sum, [, w]) => sum + w, 0);
  const seen = new Set();
  for (let pick = 0; pick < total; pick++) seen.add(drawMultiplier(() => pick));
  assert.deepEqual([...seen].sort((a, b) => a - b), config.MULTIPLIER_VALUES.map(([v]) => v));
  assert.equal(Math.min(...seen), 2);
  assert.equal(Math.max(...seen), 100);
});

test('level 1: a win with no multiplier symbol pays as normal', () => {
  const spin = play(state([5]), kingsWin());
  assert.equal(spin.baseWin, KINGS);
  assert.equal(spin.totalWin, KINGS);
  assert.equal(spin.multiplier.applied, 1);
});

test('level 1: multipliers on a winning spin are added together and multiply the spin win', () => {
  const grid = kingsWin();
  grid[3][0] = 'CASH';
  grid[4][2] = 'CASH';
  const spin = play(state([5]), grid, [3, 5]);
  assert.deepEqual(spin.multipliers, [{ reel: 3, row: 0, value: 3 }, { reel: 4, row: 2, value: 5 }]);
  assert.equal(spin.multiplier.applied, 8);
  assert.equal(spin.totalWin, KINGS * 8);
  assert.equal(spin.freeSpins.totalWin, KINGS * 8);
  assert.equal(spin.freeSpins.multiplier, 0, 'level 1 does not build the persistent multiplier');
});

test('multipliers do nothing on a spin without a win', () => {
  const grid = blank();
  grid[4][0] = 'CASH';
  for (const level of [[5], [5, 5]]) {
    const spin = play(state(level, { multiplier: 4 }), grid, [10]);
    assert.equal(spin.totalWin, 0);
    assert.equal(spin.multiplier.applied, 1);
    assert.equal(spin.freeSpins.multiplier, 4, 'nothing is added without a win');
  }
});

test('level 2: multipliers on a winning spin are also added to the persistent multiplier', () => {
  const grid = kingsWin();
  grid[4][0] = 'CASH';
  const first = play(state([5, 5]), grid, [3]);
  assert.equal(first.totalWin, KINGS * 3);
  assert.equal(first.freeSpins.multiplier, 3);

  const second = play(first.freeSpins, grid, [2]);
  assert.equal(second.multiplier.applied, 5, 'persistent 3 + new 2');
  assert.equal(second.totalWin, KINGS * 5);
  assert.equal(second.freeSpins.multiplier, 5);
});

test('the persistent multiplier applies to later wins that have no multiplier symbol', () => {
  const spin = play(state([5, 5], { multiplier: 6 }), kingsWin());
  assert.equal(spin.totalWin, KINGS * 6);
  assert.equal(spin.freeSpins.multiplier, 6);
});

test('back on level 1 the persistent multiplier is kept and used but no longer grows', () => {
  const grid = kingsWin();
  grid[4][0] = 'CASH';
  const spin = play(state([5], { multiplier: 6 }), grid, [4]);
  assert.equal(spin.multiplier.applied, 10);
  assert.equal(spin.totalWin, KINGS * 10);
  assert.equal(spin.freeSpins.multiplier, 6);
});

test('level 3: wilds that land become sticky', () => {
  const grid = blank();
  grid[1][0] = 'WILD';
  grid[3][2] = 'WILD';
  const spin = play(state([5, 5, 5]), grid);
  assert.deepEqual(spin.newStickyWilds, [[1, 0], [3, 2]]);
  assert.deepEqual(spin.freeSpins.stickyWilds, [[1, 0], [3, 2]]);
});

test('level 3: sticky wilds stay in place on later spins and are not counted twice', () => {
  const st = state([5, 5, 5], { stickyWilds: [[1, 1]] });
  const grid = blank();
  grid[0][1] = 'K';
  grid[2][1] = 'K'; // K, sticky wild, K on the middle row
  grid[4][2] = 'WILD';
  const spin = play(st, grid);
  assert.equal(spin.grid[1][1], 'WILD');
  assert.equal(spin.baseWin, KINGS);
  assert.deepEqual(spin.newStickyWilds, [[4, 2]]);
  assert.deepEqual(spin.freeSpins.stickyWilds, [[1, 1], [4, 2]]);
});

test('levels 1 and 2: wilds are not sticky, but earlier sticky wilds are kept and still in play', () => {
  for (const counters of [[5], [5, 5]]) {
    const st = state(counters, { stickyWilds: [[1, 1]] });
    const grid = blank();
    grid[0][1] = 'K';
    grid[2][1] = 'K';
    grid[4][2] = 'WILD';
    const spin = play(st, grid);
    assert.equal(spin.grid[1][1], 'WILD');
    assert.equal(spin.baseWin, KINGS);
    assert.deepEqual(spin.newStickyWilds, []);
    assert.deepEqual(spin.freeSpins.stickyWilds, [[1, 1]]);
  }
});

test('a sticky wild covers a scatter or multiplier that lands under it', () => {
  const st = state([5, 5, 5], { stickyWilds: [[0, 0], [2, 0]] });
  const grid = blank();
  grid[0][0] = 'BONUS';
  grid[2][0] = 'CASH';
  const spin = play(st, grid);
  assert.equal(spin.scatters.count, 0);
  assert.deepEqual(spin.multipliers, []);
});

test('level 3 keeps using the persistent multiplier and still multiplies by symbols on the spin', () => {
  const grid = kingsWin();
  grid[4][0] = 'CASH';
  const spin = play(state([5, 5, 5], { multiplier: 3 }), grid, [2]);
  assert.equal(spin.totalWin, KINGS * 5);
  assert.equal(spin.freeSpins.multiplier, 3);
});

test('multiplier and sticky wilds survive the drop back to a lower level', () => {
  const st = state([4, 6, 1], { multiplier: 7, stickyWilds: [[2, 2]] });
  const spin = play(st, blank());
  assert.deepEqual(spin.feature, { type: 'levelDown', level: 2, remaining: 6 });
  assert.equal(spin.freeSpins.multiplier, 7);
  assert.deepEqual(spin.freeSpins.stickyWilds, [[2, 2]]);
});

test('win cap: a spin that reaches the cap pays only what is left and ends the feature', () => {
  const cap = config.MAX_WIN * 100;
  const st = state([5, 4], { totalWin: cap - 30, multiplier: 50 });
  const result = play(st, kingsWin());
  assert.ok(result.baseWin * 50 > 30); // would have paid more than the room left
  assert.equal(result.totalWin, 30);
  assert.equal(result.freeSpins, null);
  assert.deepEqual(result.feature, { type: 'end', level: 2, totalWin: cap, capped: true });
});

test('win cap: the triggering spin counts towards it', () => {
  const cap = config.MAX_WIN * 100;
  const st = state([5], { totalWin: cap - 1000, triggerWin: 990, multiplier: 50 });
  const result = play(st, kingsWin());
  assert.equal(result.totalWin, 10);
  assert.equal(result.feature.capped, true);
});

test('win cap: wins below it are untouched', () => {
  const result = play(state([5]), kingsWin());
  assert.equal(result.totalWin, P.K[3] * LINE_BET);
  assert.notEqual(result.freeSpins, null);
});

test('level 3: a reel lands a wild with its own chance, 5 points less per sticky wild on it', () => {
  const rule = config.FREE_SPINS.rules[3];
  assert.deepEqual(rule.wildChance, [10, 20, 20, 25, 25]);
  // Every roll comes up 7: only reels whose chance is above 7 land a wild. Reel 1 has
  // one sticky wild (10 - 5 = 5), reel 5 has two (25 - 10 = 15).
  const st = state([5, 5, 3], { stickyWilds: [[0, 0], [4, 0], [4, 1]] });
  let stops = config.REELS;
  const rng = (n) => (stops-- > 0 ? 0 : n === 100 ? 7 : 0);
  const spin = playFreeSpin(st, rng);
  const landedOn = spin.newStickyWilds.map(([reel]) => reel);
  assert.deepEqual(landedOn, [1, 2, 3, 4]);
  assert.deepEqual(spin.newStickyWilds.find(([reel]) => reel === 4), [4, 2]);
});
