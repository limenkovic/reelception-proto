'use strict';

const REEL_SETS = require('./reelsets');

// Game definition for the default 5x3 slot. Everything the math depends on lives here.

const REELS = 5;
const ROWS = 3;

const WILD = 'WILD';
const SCATTER = 'BONUS';
const MULTIPLIER = 'CASH';

// Display names. The client loads art from assets/symbols/<id in lowercase>.png.
// BONUS is the scatter. CASH is the multiplier symbol, on the reels in free spins only.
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
  BONUS: { name: 'Bonus' },
  CASH: { name: 'Multiplier' },
};

// Payouts as multiples of the line bet, indexed by count of matching symbols (3, 4, 5).
const PAYTABLE = {
  J: { 3: 5, 4: 15, 5: 50 },
  Q: { 3: 5, 4: 15, 5: 50 },
  K: { 3: 5, 4: 20, 5: 75 },
  A: { 3: 5, 4: 20, 5: 75 },
  BOSS: { 3: 15, 4: 40, 5: 150 },
  SOLDIER: { 3: 20, 4: 60, 5: 200 },
  ARCHITECT: { 3: 25, 4: 75, 5: 250 },
  HACKER: { 3: 25, 4: 100, 5: 400 },
  AGENT: { 3: 50, 4: 200, 5: 1000 },
  WILD: { 3: 50, 4: 200, 5: 1000 },
};

// Multiplier symbols (CASH) are on the free spins reels only. They pay nothing, do not
// form lines and wilds do not stand in for them. Each one lands with a value drawn
// from this table ([value, weight]; a higher weight is more likely).
const MULTIPLIER_VALUES = [
  [2, 300], [3, 250], [4, 150], [5, 120], [8, 70], [10, 50],
  [15, 25], [20, 15], [25, 10], [50, 6], [75, 3], [100, 1],
];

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
const START_BALANCE = 10000;

// Free spins. Scatters count anywhere in the window; a reel can show at most one.
// Levels stack: moving up a level pauses the current one, and when the new level's
// spins run out the game drops back and plays the spins that were left.
const FREE_SPINS = {
  levels: 3,
  // Level being entered -> scatter count -> spins awarded for that level.
  awards: {
    1: { 3: 15, 4: 20, 5: 25 }, // base game -> level 1
    2: { 3: 10, 4: 15, 5: 20 }, // level 1 -> level 2
    3: { 3: 5, 4: 10, 5: 15 }, // level 2 -> level 3
  },
  // During free spins, this many scatters (short of a level-up) add spins to the current level.
  retriggerScatters: 2,
  retriggerSpins: 2,
  // What each level adds. On every level the multipliers on a winning spin are added
  // together and multiply that spin's win.
  //   persistMultipliers: those multipliers are also added to a multiplier that stays
  //                       for the rest of the feature.
  //   stickyWilds:        wilds that land stay in place for the rest of the feature.
  // Whatever has been built up carries over to every level played afterwards.
  rules: {
    1: {},
    2: { persistMultipliers: true },
    3: { stickyWilds: true },
  },
};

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
  SYMBOLS,
  PAYTABLE,
  MULTIPLIER_VALUES,
  PAYLINES,
  BETS,
  DEFAULT_BET,
  START_BALANCE,
  FREE_SPINS,
  MODES,
  REEL_SETS,
  REEL_STRIPS,
  modeFor,
  stripsFor,
};
