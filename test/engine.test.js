'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { evaluateLine, evaluateGrid, spinReels, playRound } = require('../server/game/engine');

const P = config.PAYTABLE;

test('three of a kind from the left pays', () => {
  const r = evaluateLine(['BELL', 'BELL', 'BELL', 'CHERRY', 'LEMON']);
  assert.deepEqual(r, { symbol: 'BELL', count: 3, multiplier: P.BELL[3] });
});

test('two of a kind does not pay', () => {
  assert.equal(evaluateLine(['BELL', 'BELL', 'CHERRY', 'BELL', 'BELL']).multiplier, 0);
});

test('a match that does not start on reel 1 does not pay', () => {
  assert.equal(evaluateLine(['LEMON', 'BELL', 'BELL', 'BELL', 'BELL']).multiplier, 0);
});

test('wild substitutes in the middle and at the start', () => {
  assert.equal(evaluateLine(['PLUM', 'WILD', 'PLUM', 'PLUM', 'CHERRY']).count, 4);
  const r = evaluateLine(['WILD', 'SEVEN', 'SEVEN', 'SEVEN', 'SEVEN']);
  assert.deepEqual(r, { symbol: 'SEVEN', count: 5, multiplier: P.SEVEN[5] });
});

test('leading wilds pay as wilds when that is worth more', () => {
  // 3 wilds (100) beats 4 cherries (15)
  const r = evaluateLine(['WILD', 'WILD', 'WILD', 'CHERRY', 'LEMON']);
  assert.deepEqual(r, { symbol: 'WILD', count: 3, multiplier: P.WILD[3] });
});

test('five wilds pay the top prize', () => {
  assert.equal(evaluateLine(['WILD', 'WILD', 'WILD', 'WILD', 'WILD']).multiplier, P.WILD[5]);
});

test('evaluateGrid pays each winning line and reports positions', () => {
  // Middle row is all cherries; top and bottom rows have no wins.
  const grid = [
    ['LEMON', 'CHERRY', 'BELL'],
    ['PLUM', 'CHERRY', 'ORANGE'],
    ['BELL', 'CHERRY', 'LEMON'],
    ['ORANGE', 'CHERRY', 'PLUM'],
    ['SEVEN', 'CHERRY', 'DIAMOND'],
  ];
  const { wins, totalWin } = evaluateGrid(grid, 2);
  const middle = wins.find((w) => w.line === 0);
  assert.equal(middle.payout, P.CHERRY[5] * 2);
  assert.deepEqual(middle.positions, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
  assert.equal(totalWin, wins.reduce((sum, w) => sum + w.payout, 0));
});

test('spinReels reads consecutive strip positions and wraps around', () => {
  const lastStops = config.REEL_STRIPS.map((strip) => strip.length - 1);
  let reel = 0;
  const { grid } = spinReels(() => lastStops[reel++]);
  config.REEL_STRIPS.forEach((strip, i) => {
    assert.deepEqual(grid[i], [strip[strip.length - 1], strip[0], strip[1]]);
  });
});

test('playRound returns a full grid and whole-credit wins for every bet', () => {
  for (const bet of config.BETS) {
    const round = playRound(bet);
    assert.equal(round.grid.length, config.REELS);
    assert.ok(round.grid.every((col) => col.length === config.ROWS));
    assert.ok(Number.isInteger(round.totalWin));
  }
});
