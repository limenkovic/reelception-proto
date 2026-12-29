'use strict';

const crypto = require('crypto');
const config = require('./config');

const { REELS, ROWS, WILD, SCATTERS, PAYTABLE, PAYLINES, REEL_STRIPS } = config;

const defaultRng = (max) => crypto.randomInt(max);

// Returns grid[reel][row] plus the stop index used on each reel.
function spinReels(rng = defaultRng, strips = REEL_STRIPS) {
  const stops = [];
  const grid = [];
  for (let reel = 0; reel < REELS; reel++) {
    const strip = strips[reel];
    const stop = rng(strip.length);
    stops.push(stop);
    const column = [];
    for (let row = 0; row < ROWS; row++) {
      column.push(strip[(stop + row) % strip.length]);
    }
    grid.push(column);
  }
  return { grid, stops };
}

function payFor(symbol, count) {
  return (PAYTABLE[symbol] && PAYTABLE[symbol][count]) || 0;
}

// Best left-to-right win for the 5 symbols on one line, in line-bet multiples.
// Wilds substitute for any symbol; a run of leading wilds can also pay as wilds,
// and the player gets whichever is higher.
function evaluateLine(symbols) {
  let wildRun = 0;
  while (wildRun < symbols.length && symbols[wildRun] === WILD) wildRun++;

  let best = { symbol: null, count: 0, multiplier: 0 };

  const wildPay = payFor(WILD, wildRun);
  if (wildPay > 0) best = { symbol: WILD, count: wildRun, multiplier: wildPay };

  if (wildRun < symbols.length) {
    const target = symbols[wildRun];
    let count = wildRun + 1;
    while (count < symbols.length && (symbols[count] === target || symbols[count] === WILD)) count++;
    const pay = payFor(target, count);
    if (pay > best.multiplier) best = { symbol: target, count, multiplier: pay };
  }

  return best;
}

function evaluateGrid(grid, lineBet) {
  const wins = [];
  let totalWin = 0;
  PAYLINES.forEach((line, lineIndex) => {
    const symbols = line.map((row, reel) => grid[reel][row]);
    const result = evaluateLine(symbols);
    if (result.multiplier > 0) {
      const payout = result.multiplier * lineBet;
      totalWin += payout;
      wins.push({
        line: lineIndex,
        symbol: result.symbol,
        count: result.count,
        payout,
        positions: line.slice(0, result.count).map((row, reel) => [reel, row]),
      });
    }
  });
  return { wins, totalWin };
}

// All [reel, row] positions showing the given symbol.
function findSymbol(grid, wanted) {
  const positions = [];
  grid.forEach((column, reel) => {
    column.forEach((symbol, row) => {
      if (symbol === wanted) positions.push([reel, row]);
    });
  });
  return positions;
}

// Scatters count anywhere in the window. `symbols` names the scatter at each position.
function findScatters(grid) {
  const positions = [];
  const symbols = [];
  grid.forEach((column, reel) => {
    column.forEach((symbol, row) => {
      if (SCATTERS.includes(symbol)) {
        positions.push([reel, row]);
        symbols.push(symbol);
      }
    });
  });
  return { count: positions.length, positions, symbols };
}

// One base game spin for a total bet. Does not touch balances or feature state; the
// caller owns those. `tweak(grid)` may alter the grid before it is evaluated (cheats).
function playRound(totalBet, rng = defaultRng, strips = REEL_STRIPS, tweak = null) {
  const lineBet = totalBet / PAYLINES.length;
  const { grid, stops } = spinReels(rng, strips);
  if (tweak) tweak(grid);
  const { wins, totalWin } = evaluateGrid(grid, lineBet);
  return { grid, stops, wins, totalWin, scatters: findScatters(grid) };
}

module.exports = { defaultRng, spinReels, evaluateLine, evaluateGrid, findSymbol, findScatters, playRound };
