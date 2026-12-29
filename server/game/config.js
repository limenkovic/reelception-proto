'use strict';

const REEL_SETS = require('./reelsets');

// Game definition for the default 5x3 slot. Everything the math depends on lives here.

const REELS = 5;
const ROWS = 3;

const WILD = 'WILD';
const SCATTER = 'BONUS';
const MULTIPLIER = 'CASH';
// Every symbol that acts as a scatter: BONUS, and the four gems of the gem math
// versions (server/game/mathVersions.js). None of them pays or forms a line, and
// wilds do not stand in for them.
const SCATTERS = [SCATTER, 'SILVER', 'GOLD', 'DIAMOND', 'EMERALD'];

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
  SILVER: { name: 'Silver' },
  GOLD: { name: 'Gold' },
  DIAMOND: { name: 'Diamond' },
  EMERALD: { name: 'Emerald' },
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
// from this table ([value, weight]; a higher weight is more likely).
const MULTIPLIER_VALUES = [
  [2, 900], [3, 600], [4, 250], [5, 150], [8, 60], [10, 30],
  [15, 8], [20, 4], [25, 2], [50, 1], [75, 1], [100, 1],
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
const START_BALANCE = 100000;

// Free spins. Scatters count anywhere in the window; a reel can show at most one.
// Levels stack: moving up a level pauses the current one, and when the new level's
// spins run out the game drops back and plays the spins that were left.
// Most a round can pay, in bets. A round is a paid spin plus the free spins it leads
// to. When the free spins reach the cap they pay up to it and end at once.
const MAX_WIN = 20000;

// Scatter-rich base reels. Every base spin is an independent draw: with chance
// RICH_REELS.chance it is drawn from REEL_SETS.baseRich, otherwise from the ordinary
// base reels, whatever happened before. The ordinary reels carry one scatter each, so
// they rarely trigger; the rich reels bring most of the features and, more often,
// two scatters and the anticipation that goes with them.
const RICH_REELS = { chance: 0.081 };

// Buy bonus: pay `price` bets for a spin that starts free spins. `guarantee` lists the
// levels that are sure to be reached: a spin on the level below that does not trigger
// the level by itself may be forced to, with a chance rising in a straight line from 0
// on that level's first spin to certain on its last (freeSpins.guaranteeBoost).
const BUY_BONUS = [
  { id: 1, name: 'Free spins', text: 'Starts free spins on level 1.', price: 100, guarantee: [] },
  { id: 2, name: 'Level 2 guaranteed', text: 'Level 2 is sure to be triggered during level 1.', price: 245, guarantee: [2] },
  { id: 3, name: 'Level 3 guaranteed', text: 'Level 2 is sure to come during level 1, then level 3 during level 2.', price: 775, guarantee: [2, 3] },
];

const FREE_SPINS = {
  levels: 3,
  // Level being entered -> scatter count -> spins awarded for that level.
  awards: {
    1: { 3: 10, 4: 12, 5: 15 }, // base game -> level 1
    2: { 3: 6, 4: 8, 5: 10 }, // level 1 -> level 2
    3: { 3: 3 }, // level 2 -> level 3: always 3 spins
  },
  // Retrigger per level: this many scatters (short of a level-up) add spins. `spins`
  // lists what is added to each level's counter, level 1 first; the last entry is the
  // level being played. The scatter counts match where the scatter sits on each
  // level's reels (see reelsets.js): every reel on level 1, reels 1, 3 and 5 on
  // level 2, reel 3 only on level 3.
  retrigger: {
    1: { scatters: 2, spins: [1] },
    2: { scatters: 2, spins: [3, 1] },
    3: { scatters: 1, spins: [9, 3, 1] },
  },
  // What each level adds. On every level the multipliers on a winning spin are added
  // together and multiply that spin's win.
  //   persistMultipliers: those multipliers are also added to a multiplier that stays
  //                       for the rest of the feature.
  //   stickyWilds:        wilds that land stay in place for the rest of the feature.
  // Whatever has been built up carries over to every level played afterwards.
  rules: {
    1: {},
    2: { persistMultipliers: true },
    // Level 3 wilds are not on the reel strips. Each reel lands one with the chance
    // given in wildChance (percent, reel 1 first), less wildChanceStep for every
    // sticky wild already on that reel.
    3: { stickyWilds: true, wildChance: [10, 20, 20, 25, 25], wildChanceStep: 5 },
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
