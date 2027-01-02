'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const { evaluateLine, evaluateGrid, spinReels, playRound } = require('../server/game/engine');

const P = config.PAYTABLE;

test('three of a kind from the left pays', () => {
  const r = evaluateLine(['BOSS', 'BOSS', 'BOSS', 'J', 'Q']);
  assert.deepEqual(r, { symbol: 'BOSS', count: 3, multiplier: P.BOSS[3] });
});

test('two of a kind does not pay', () => {
  assert.equal(evaluateLine(['BOSS', 'BOSS', 'J', 'BOSS', 'BOSS']).multiplier, 0);
});

test('a match that does not start on reel 1 does not pay', () => {
  assert.equal(evaluateLine(['Q', 'BOSS', 'BOSS', 'BOSS', 'BOSS']).multiplier, 0);
});

test('wild substitutes in the middle and at the start', () => {
  assert.equal(evaluateLine(['K', 'WILD', 'K', 'K', 'J']).count, 4);
  const r = evaluateLine(['WILD', 'AGENT', 'AGENT', 'AGENT', 'AGENT']);
  assert.deepEqual(r, { symbol: 'AGENT', count: 5, multiplier: P.AGENT[5] });
});

test('leading wilds pay as wilds when that is worth more', () => {
  const r = evaluateLine(['WILD', 'WILD', 'WILD', 'J', 'Q']);
  assert.ok(P.WILD[3] > P.J[4]);
  assert.deepEqual(r, { symbol: 'WILD', count: 3, multiplier: P.WILD[3] });
});

test('five wilds pay the top prize', () => {
  assert.equal(evaluateLine(['WILD', 'WILD', 'WILD', 'WILD', 'WILD']).multiplier, P.WILD[5]);
});

test('evaluateGrid pays each winning line and reports positions', () => {
  // Middle row is all jacks; top and bottom rows have no wins.
  const grid = [
    ['Q', 'J', 'BOSS'],
    ['K', 'J', 'A'],
    ['BOSS', 'J', 'Q'],
    ['A', 'J', 'K'],
    ['AGENT', 'J', 'HACKER'],
  ];
  const { wins, totalWin } = evaluateGrid(grid, 2);
  const middle = wins.find((w) => w.line === 0);
  assert.equal(middle.payout, P.J[5] * 2);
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

test('every symbol on the reels has a name and a paytable entry', () => {
  const onReels = new Set(config.REEL_STRIPS.flat());
  for (const symbol of onReels) {
    assert.ok(config.SYMBOLS[symbol], symbol);
    if (symbol !== config.SCATTER) assert.ok(config.PAYTABLE[symbol], symbol);
  }
  assert.ok(!onReels.has(config.MULTIPLIER), 'no multiplier symbols in the base game');
});

test('multiplier symbols pay nothing, do not form lines and wilds do not stand in for them', () => {
  assert.equal(evaluateLine(['CASH', 'CASH', 'CASH', 'CASH', 'CASH']).multiplier, 0);
  assert.equal(evaluateLine(['CASH', 'WILD', 'WILD', 'J', 'J']).multiplier, 0);
  assert.equal(evaluateLine(['J', 'J', 'CASH', 'J', 'J']).multiplier, 0);
});

test('scatters pay nothing on a line and wilds do not stand in for them', () => {
  assert.equal(evaluateLine(['SILVER', 'SILVER', 'SILVER', 'SILVER', 'SILVER']).multiplier, 0);
  assert.equal(evaluateLine(['SILVER', 'WILD', 'WILD', 'J', 'J']).multiplier, 0);
});

test('there are three base game and four free spins reel sets of five reels', () => {
  assert.deepEqual(Object.keys(config.REEL_SETS).sort(), [...config.BASE_REELS, ...config.FS_REELS].map((set) => set.id).sort());
  for (const mode of Object.keys(config.REEL_SETS)) {
    assert.equal(config.REEL_SETS[mode].length, config.REELS, mode);
    for (const strip of config.REEL_SETS[mode]) assert.ok(strip.length >= config.ROWS, mode);
  }
  assert.equal(config.stripsFor(0), config.REEL_SETS.base);
  assert.equal(config.stripsFor(2), config.REEL_SETS.fsBase);
});

test('the reel sets are separate copies, so tuning one mode cannot change another', () => {
  for (const a of Object.keys(config.REEL_SETS)) {
    for (const b of Object.keys(config.REEL_SETS)) {
      if (a === b) continue;
      config.REEL_SETS[a].forEach((strip, reel) => {
        assert.notEqual(strip, config.REEL_SETS[b][reel], `${a} and ${b} share reel ${reel + 1}`);
      });
    }
  }
});

test('reel sets only use known symbols', () => {
  for (const mode of Object.keys(config.REEL_SETS)) {
    for (const symbol of new Set(config.REEL_SETS[mode].flat())) {
      assert.ok(config.SYMBOLS[symbol], `${mode}: unknown symbol ${symbol}`);
    }
  }
});

test('no reel in any mode can show two scatters at once', () => {
  for (const mode of Object.keys(config.REEL_SETS)) {
    config.REEL_SETS[mode].forEach((strip, reel) => {
      for (let stop = 0; stop < strip.length; stop++) {
        const window = [0, 1, 2].map((row) => strip[(stop + row) % strip.length]);
        assert.ok(window.filter((s) => config.SCATTERS.includes(s)).length <= 1, `${mode} reel ${reel + 1} stop ${stop}`);
      }
    });
  }
});

test('every bet splits into a whole number of cents per line', () => {
  for (const bet of config.BETS) {
    assert.ok(Number.isInteger(bet / config.PAYLINES.length), String(bet));
  }
});

test('scatters are on the base game reels only, and only the base game scatter', () => {
  for (const set of config.FS_REELS) assert.ok(!config.REEL_SETS[set.id].flat().some((s) => config.SCATTERS.includes(s)), set.id);
  for (const set of config.BASE_REELS) assert.ok(!config.REEL_SETS[set.id].flat().some((s) => s === 'DIAMOND' || s === 'EMERALD'), set.id);
});

test('the wild-rich and the multiplier-rich free spins reels carry more of their symbol', () => {
  const perSpin = (id, symbol) => config.REEL_SETS[id].reduce((sum, strip) => sum + (3 * strip.filter((s) => s === symbol).length) / strip.length, 0);
  assert.ok(perSpin('fsWild', config.WILD) > 1.5 * perSpin('fsBase', config.WILD));
  assert.ok(perSpin('fsMult', config.MULTIPLIER) > 1.5 * perSpin('fsBase', config.MULTIPLIER));
  assert.ok(perSpin('fsWild', config.MULTIPLIER) < 0.6 * perSpin('fsMult', config.MULTIPLIER));
  assert.ok(perSpin('fsMult', config.WILD) < 0.7 * perSpin('fsWild', config.WILD));
});
