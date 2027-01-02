'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const freeSpins = require('../server/game/freeSpins');

const BET = 100;
// A board without a win: every reel shows one symbol, no three alike from the left.
const blank = () => [0, 1, 2, 3, 4].map((i) => Array(3).fill('JQKAJ'[i]));
// Plays one free spin that lands `cells` ({ 'reel,row': symbol }) on a blank board;
// `win` adds three kings on the bottom row.
function spin(state, cells = {}, win = false) {
  return freeSpins.playFreeSpin(state, undefined, (grid) => {
    blank().forEach((column, reel) => column.forEach((symbol, row) => { grid[reel][row] = symbol; }));
    if (win) for (let reel = 0; reel < 3; reel++) grid[reel][2] = 'K';
    for (const [at, symbol] of Object.entries(cells)) {
      const [reel, row] = at.split(',').map(Number);
      grid[reel][row] = symbol;
    }
  });
}
const start = (scatters = 3) => freeSpins.afterBaseSpin(scatters, BET).freeSpins;

test('three, four and five scatters start level 1 with the configured spins', () => {
  assert.equal(freeSpins.afterBaseSpin(2, BET).freeSpins, null);
  for (const count of [3, 4, 5]) {
    const out = freeSpins.afterBaseSpin(count, BET);
    assert.deepEqual(out.freeSpins.counters, [config.FREE_SPINS.awards[count]]);
    assert.equal(out.feature.type, 'trigger');
  }
});

test('level 1: wilds and multipliers work for that spin only', () => {
  const a = spin(start(), { '3,0': 'CASH', '4,0': 'WILD' }, true);
  assert.equal(a.multiplier.applied, a.multiplier.fromSymbols);
  assert.ok(a.baseWin > 0);
  assert.equal(a.totalWin, a.baseWin * a.multiplier.fromSymbols);
  assert.deepEqual(a.freeSpins.silver, { multiplier: 0, wilds: [] });
  assert.deepEqual(a.freeSpins.gold, { multiplier: 0, wilds: [] });
  const b = spin(a.freeSpins, {}, true);
  assert.equal(b.totalWin, b.baseWin);
});

test('a multiplier without a win multiplies nothing', () => {
  const a = spin(start(), { '3,0': 'CASH' });
  assert.equal(a.totalWin, 0);
  assert.equal(a.multiplier.applied, 1);
});

test('the diamond R needs a wild or a multiplier on the board', () => {
  const a = spin(start(), { '4,1': 'DIAMOND' });
  assert.equal(a.opened, null);
  assert.equal(freeSpins.currentLevel(a.freeSpins), 1);
});

test('the diamond R opens level 2 and carries the wilds and multipliers of the board', () => {
  const a = spin(start(), { '4,1': 'DIAMOND', '1,0': 'WILD', '3,0': 'CASH' });
  assert.equal(a.feature.type, 'levelUp');
  assert.deepEqual(a.freeSpins.counters, [config.FREE_SPINS.awards[3] - 1, config.FREE_SPINS.levelSpins[2]]);
  assert.deepEqual(a.freeSpins.silver.wilds, [[1, 0]]);
  assert.equal(a.freeSpins.silver.multiplier, a.multiplier.fromSymbols); // collected without a win
  assert.equal(a.locked, 'silver');
});

test('level 2: wilds freeze, the multiplier persists and grows on winning spins only', () => {
  let state = spin(start(), { '4,1': 'DIAMOND', '4,0': 'WILD' }).freeSpins;
  const miss = spin(state, { '3,0': 'CASH', '3,1': 'WILD' });
  assert.equal(miss.freeSpins.silver.multiplier, 0);
  assert.deepEqual(miss.freeSpins.silver.wilds, [[4, 0], [3, 1]]);
  const hit = spin(miss.freeSpins, { '3,0': 'CASH' }, true);
  assert.equal(hit.freeSpins.silver.multiplier, hit.multiplier.fromSymbols);
  assert.equal(hit.grid[3][1], 'WILD'); // frozen wilds are on the board
  state = hit.freeSpins;
  let next = spin(state, {}, true);
  assert.equal(next.multiplier.applied, state.silver.multiplier);
  // Play out whatever level 2 has left.
  while (!next.feature) next = spin(next.freeSpins, {}, true);
  // Level 2 is over: the silver lock goes.
  assert.equal(next.feature.type, 'levelDown');
  assert.deepEqual(next.freeSpins.silver, { multiplier: 0, wilds: [] });
});

test('level 3: what lands is locked for the rest of the feature', () => {
  let state = spin(start(), { '4,1': 'DIAMOND', '0,0': 'WILD' }).freeSpins;
  const up = spin(state, { '4,1': 'EMERALD', '3,0': 'CASH' });
  assert.equal(freeSpins.currentLevel(up.freeSpins), 3);
  assert.equal(up.freeSpins.silver.multiplier, up.multiplier.fromSymbols); // collected at the move
  state = up.freeSpins;
  const silver = state.silver.multiplier;
  const top = spin(state, { '2,0': 'WILD', '3,0': 'CASH' }, true);
  assert.equal(top.locked, 'gold');
  assert.equal(top.multiplier.applied, silver + top.multiplier.fromSymbols);
  assert.deepEqual(top.freeSpins.gold.wilds, [[2, 0]]);
  assert.equal(top.freeSpins.gold.multiplier, top.multiplier.fromSymbols);
  assert.equal(top.feature.type, 'levelDown');
  assert.equal(freeSpins.currentLevel(top.freeSpins), 2);
  assert.deepEqual(top.freeSpins.silver.wilds, [[0, 0]]); // still level 2: silver stays
  // Play level 2 out: silver goes, gold stays on level 1.
  state = top.freeSpins;
  while (freeSpins.currentLevel(state) === 2) state = spin(state).freeSpins;
  assert.equal(freeSpins.currentLevel(state), 1);
  assert.deepEqual(state.silver, { multiplier: 0, wilds: [] });
  assert.deepEqual(state.gold.wilds, [[2, 0]]);
  const back = spin(state, {}, true);
  assert.equal(back.grid[2][0], 'WILD');
  assert.equal(back.multiplier.applied, state.gold.multiplier);
});

test('the feature ends when the last spin is played, and at the win cap', () => {
  let state = { ...start(), counters: [1] };
  const last = spin(state, {}, true);
  assert.equal(last.freeSpins, null);
  assert.deepEqual(last.feature, { type: 'end', level: 1, totalWin: last.baseWin });
  state = { ...start(), totalWin: config.MAX_WIN * BET - 10 };
  const capped = spin(state, {}, true);
  assert.equal(capped.totalWin, 10);
  assert.equal(capped.feature.capped, true);
});

test('a bought trigger lands exactly the scatters bought', () => {
  for (const option of config.BUY_BONUS) {
    assert.equal(freeSpins.triggerRound(BET, undefined, option.scatters).scatters.count, option.scatters);
  }
});

test('multiplier values stay inside the range of their level', () => {
  const ranges = { 1: [2, 10], 2: [5, 20], 3: [10, 100] };
  for (const level of [1, 2, 3]) {
    for (let i = 0; i < 2000; i++) {
      const value = freeSpins.drawMultiplier((n) => Math.floor(Math.random() * n), level);
      assert.ok(value >= ranges[level][0] && value <= ranges[level][1], `level ${level}: ${value}`);
    }
  }
});

test('frozen wilds alone do not let the R open the next level', () => {
  const l2 = spin(start(), { '4,1': 'DIAMOND', '0,0': 'WILD' }).freeSpins;
  const frozenOnly = spin(l2, { '4,1': 'EMERALD' });
  assert.equal(frozenOnly.opened, null);
  assert.equal(freeSpins.currentLevel(frozenOnly.freeSpins), 2);
  const newWild = spin(frozenOnly.freeSpins, { '4,1': 'EMERALD', '1,1': 'WILD' });
  assert.equal(freeSpins.currentLevel(newWild.freeSpins), 3);
});

test('only multipliers that land on level 3 reach the gold lock', () => {
  let state = spin(start(), { '4,1': 'DIAMOND', '3,0': 'CASH' }).freeSpins;
  const l2 = spin(state, { '3,0': 'CASH' }, true);
  assert.equal(l2.collected, 'silver');
  const up = spin(l2.freeSpins, { '4,1': 'EMERALD', '3,0': 'CASH' });
  assert.equal(up.collected, 'silver');
  const silver = up.freeSpins.silver.multiplier;
  const miss = spin({ ...up.freeSpins, counters: [5, 2, 2] }, { '3,0': 'CASH' });
  assert.equal(miss.collected, null);
  assert.equal(miss.freeSpins.gold.multiplier, 0);
  const hit = spin(miss.freeSpins, { '3,0': 'CASH' }, true);
  assert.equal(hit.collected, 'gold');
  assert.equal(hit.freeSpins.gold.multiplier, hit.multiplier.fromSymbols); // nothing inherited from silver
  assert.equal(hit.freeSpins.silver.multiplier, silver);
  assert.equal(hit.multiplier.applied, silver + hit.multiplier.fromSymbols); // each value counted once
});
