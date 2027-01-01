'use strict';

const REEL_SETS = require('./reelsets');

// Game definition for the default 5x3 slot. Everything the math depends on lives here.

const REELS = 5;
const ROWS = 3;

const WILD = 'WILD';
const MULTIPLIER = 'CASH';
// The scatters, all drawn as the letter R. None of them pays or forms a line, and
// wilds do not stand in for them.
//   SILVER   base game, every reel: three or more start free spins
//   DIAMOND  free spins level 1, reel 5: opens level 2
//   EMERALD  free spins level 2, reel 5: opens level 3
const SCATTER = 'SILVER';
const SCATTERS = [SCATTER, 'DIAMOND', 'EMERALD'];

// Display names. The client loads art from assets/symbols/<id in lowercase>.png.
// CASH is the multiplier symbol, on the reels in free spins only.
const SYMBOLS = {
  J: { name: 'Jack' },
  Q: { name: 'Queen' },
  K: { name: 'King' },
  A: { name: 'Ace' },
  BOSS: { name: 'Boss' },
  SOLDIER: { name: 'Soldier' },
  ARCHITECT: { name: 'Architect' },
  HACKER: { name: 'Hacker' },
  AGENT: { name: 'Agent' },
  WILD: { name: 'Wild' },
  CASH: { name: 'Multiplier' },
  SILVER: { name: 'Silver R' },
  DIAMOND: { name: 'Diamond R' },
  EMERALD: { name: 'Emerald R' },
};

// Payouts as multiples of the line bet, indexed by count of matching symbols (3, 4, 5).
const PAYTABLE = {
  J: { 3: 3, 4: 10, 5: 40 },
  Q: { 3: 3, 4: 10, 5: 40 },
  K: { 3: 5, 4: 15, 5: 60 },
  A: { 3: 5, 4: 15, 5: 60 },
  BOSS: { 3: 10, 4: 30, 5: 120 },
  SOLDIER: { 3: 12, 4: 40, 5: 160 },
  ARCHITECT: { 3: 15, 4: 50, 5: 200 },
  HACKER: { 3: 20, 4: 75, 5: 300 },
  AGENT: { 3: 30, 4: 150, 5: 750 },
  WILD: { 3: 30, 4: 150, 5: 750 },
};

// Multiplier symbols (CASH) are on the free spins reels only. They pay nothing, do not
// form lines and wilds do not stand in for them. Each one lands with a value drawn
// from its level's table ([value, weight]; a higher weight is more likely): x2 to x10
// on level 1, x5 to x20 on level 2, x10 to x100 on level 3.
const MULTIPLIER_VALUES = {
  1: [[2, 900], [3, 600], [4, 250], [5, 150], [8, 60], [10, 30]],
  2: [[5, 150], [8, 60], [10, 30], [15, 8], [20, 4]],
  3: [[10, 30], [15, 8], [20, 4], [25, 2], [50, 1], [75, 1], [100, 1]],
};

// Each payline is the row index (0 = top) to read on each of the 5 reels.
const PAYLINES = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
];

// Money is in cents everywhere on the server. Each bet must be divisible by the
// number of paylines so the line bet is a whole number of cents.
const BETS = [20, 50, 100, 200, 500];
const DEFAULT_BET = 100;
const START_BALANCE = 100000;

// Most a round can pay, in bets. A round is a paid spin plus the free spins it leads
// to. When the free spins reach the cap they pay up to it and end at once.
const MAX_WIN = 20000;

// Scatter-rich base reels. Every base spin is an independent draw: with chance
// RICH_REELS.chance it is drawn from REEL_SETS.baseRich, otherwise from the ordinary
// base reels, whatever happened before. The ordinary reels carry one scatter each, so
// they rarely trigger; the rich reels bring most of the features and, more often,
// two scatters and the anticipation that goes with them.
const RICH_REELS = { chance: 0.1055 };

// Free spins (server/game/freeSpins.js has the rules). Levels stack: moving up pauses
// the level below, and when the upper level's spins run out play drops back to the
// spins that were left. The numbers of spins can be changed while the server runs
// (tuning screen).
const FREE_SPINS = {
  levels: 3,
  // Spins on level 1 for this many scatters in the base game.
  awards: { 3: 9, 4: 12, 5: 15 },
  // Spins a level starts with when its R lands on the level below.
  levelSpins: { 2: 3, 3: 1 },
  // The R on reel 5 that opens the next level, by the level it lands on.
  opens: { 1: 'DIAMOND', 2: 'EMERALD' },
};

// Buy bonus: pay `price` bets for a spin that lands exactly `scatters` scatters and so
// starts free spins with the spins that number gives. Prices are placeholders.
const BUY_BONUS = [
  { id: 1, scatters: 3, price: 100 },
  { id: 2, scatters: 4, price: 150 },
  { id: 3, scatters: 5, price: 200 },
];

// Reel strips live in reelsets.js, one set per game mode.
const MODES = ['base', 'fs1', 'fs2', 'fs3'];

// Mode name for a free spins level; level 0 or undefined = base game.
function modeFor(level) {
  return level ? `fs${level}` : 'base';
}

function stripsFor(level) {
  return REEL_SETS[modeFor(level)];
}

// Base game strips, kept under this name for the code that only deals with the base game.
const REEL_STRIPS = REEL_SETS.base;

module.exports = {
  REELS,
  ROWS,
  WILD,
  SCATTER,
  MULTIPLIER,
  SCATTERS,
  SYMBOLS,
  PAYTABLE,
  MULTIPLIER_VALUES,
  PAYLINES,
  BETS,
  DEFAULT_BET,
  START_BALANCE,
  FREE_SPINS,
  MAX_WIN,
  RICH_REELS,
  BUY_BONUS,
  MODES,
  REEL_SETS,
  REEL_STRIPS,
  modeFor,
  stripsFor,
};
