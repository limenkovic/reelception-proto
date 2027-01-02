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
  SOLDIER: { name: 'Soldier' },
  ARCHITECT: { name: 'Architect' },
  HACKER: { name: 'Hacker' },
  BOSS: { name: 'Boss' },
  AGENT: { name: 'Agent' },
  WILD: { name: 'Wild' },
  CASH: { name: 'Multiplier' },
  SILVER: { name: 'Silver R' },
  DIAMOND: { name: 'Diamond R' },
  EMERALD: { name: 'Emerald R' },
};

// Payouts as multiples of the line bet, indexed by count of matching symbols (3, 4, 5).
const PAYTABLE = {
  J: { 3: 2, 4: 6, 5: 20 },
  Q: { 3: 2, 4: 6, 5: 20 },
  K: { 3: 3, 4: 10, 5: 30 },
  A: { 3: 3, 4: 10, 5: 30 },
  SOLDIER: { 3: 10, 4: 30, 5: 100 },
  ARCHITECT: { 3: 10, 4: 30, 5: 100 },
  HACKER: { 3: 10, 4: 30, 5: 100 },
  BOSS: { 3: 15, 4: 50, 5: 150 },
  AGENT: { 3: 15, 4: 50, 5: 150 },
  WILD: { 3: 15, 4: 50, 5: 200 },
};

// Multiplier symbols (CASH) are on the free spins reels only. They pay nothing, do not
// form lines and wilds do not stand in for them. Each one lands with a value drawn
// from its level's table ([value, weight]; a higher weight is more likely): x2 to x10
// on level 1, x5 to x20 on level 2, x10 to x100 on level 3.
const MULTIPLIER_VALUES = {
  1: [[2, 900], [3, 600], [4, 250], [5, 150], [8, 60], [10, 30]],
  2: [[5, 250], [8, 30], [10, 10], [15, 2], [20, 1]],
  3: [[10, 170], [15, 18], [20, 6], [25, 3], [50, 1], [75, 1], [100, 1]],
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

// Base game reel sets. Every base spin is an independent draw: it is played on one of
// these sets, picked with a chance in proportion to its weight, whatever happened
// before. The strips are REEL_SETS[id].
//   base         the ordinary reels: few scatters, so they rarely trigger
//   baseRich     more scatters: brings most of the features and, more often, two
//                scatters and the anticipation that goes with them
//   baseStacked  symbols in stacks of `stack` (a full reel of one symbol), for wins on
//                many lines at once
const BASE_REELS = [
  { id: 'base', name: 'Base reels', weight: 61.35 },
  { id: 'baseRich', name: 'Scatter-rich reels', weight: 20.21 },
  { id: 'baseStacked', name: 'Stacked reels', weight: 18.44, stack: 3 },
];

// The reel sets with the chance of each, [{ id, name, strips, chance }].
function baseReels() {
  const total = BASE_REELS.reduce((sum, set) => sum + set.weight, 0);
  return BASE_REELS.map((set) => ({ id: set.id, name: set.name, strips: REEL_SETS[set.id], chance: set.weight / total }));
}

// Draws the reel set for a base spin. `random` returns a number from 0 up to 1.
function drawBaseReels(random = Math.random) {
  const sets = baseReels();
  let pick = random();
  for (const set of sets) {
    if (pick < set.chance) return set;
    pick -= set.chance;
  }
  return sets[0];
}

// Free spins (server/game/freeSpins.js has the rules). Levels stack: moving up pauses
// the level below, and when the upper level's spins run out play drops back to the
// spins that were left. The numbers of spins can be changed while the server runs
// (tuning screen).
const FREE_SPINS = {
  levels: 3,
  // Spins on level 1 for this many scatters in the base game.
  awards: { 3: 9, 4: 12, 5: 15 },
  // Spins a level starts with when its R lands on the level below.
  levelSpins: { 2: 4, 3: 1 },
  // The R on reel 5 that opens the next level, by the level it lands on.
  opens: { 1: 'DIAMOND', 2: 'EMERALD' },
  // On level 3 an R (the silver one) adds spins to level 3 instead. Like the others it
  // counts only when the spin also shows a multiplier or a new wild.
  respin: { level: 3, symbol: 'SILVER', spins: 1 },
};

// Buy bonus: pay `price` bets for a spin that lands exactly `scatters` scatters and so
// starts free spins with the spins that number gives. Prices are the average payout
// divided by 0.95, so each option returns about 95%.
const BUY_BONUS = [
  { id: 1, scatters: 3, price: 56.5 },
  { id: 2, scatters: 4, price: 78 },
  { id: 3, scatters: 5, price: 101 },
];

// Game modes: the base game and the three free spins levels (backgrounds, music, and
// which reels can show a scatter).
const MODES = ['base', 'fs1', 'fs2', 'fs3'];

// Mode name for a free spins level; level 0 or undefined = base game.
function modeFor(level) {
  return level ? `fs${level}` : 'base';
}

// Free spins reel sets. Every free spin is an independent draw from one of these sets,
// picked with a chance in proportion to its weight on the level being played. They are
// built from the base game sets, without scatters: the base and the stacked copy carry
// few wilds and multiplier symbols, the wild-rich and the multiplier-rich set carry
// many of the one and few of the other. The R is
// not on the strips: `opens` is how many spins in 10,000 on that set and level land it
// on reel 5, on a row without a frozen wild (the R that opens the next level on levels
// 1 and 2, the respin R on level 3).
const FS_REELS = [
  { id: 'fsBase', name: 'Base reels', weights: { 1: 50, 2: 50, 3: 50 }, opens: { 1: 1200, 2: 1200, 3: 0 } },
  { id: 'fsWild', name: 'Wild-rich reels', weights: { 1: 15, 2: 15, 3: 15 }, opens: { 1: 1200, 2: 1200, 3: 0 } },
  { id: 'fsMult', name: 'Multiplier-rich reels', weights: { 1: 15, 2: 15, 3: 15 }, opens: { 1: 1200, 2: 1200, 3: 0 } },
  { id: 'fsStacked', name: 'Stacked reels', weights: { 1: 20, 2: 20, 3: 20 }, opens: { 1: 600, 2: 600, 3: 0 }, stack: 3 },
];

// The free spins reel sets of a level with the chance of each and the chance that the R
// lands on a spin of it: [{ id, name, strips, chance, rChance }].
function fsReels(level) {
  const total = FS_REELS.reduce((sum, set) => sum + set.weights[level], 0);
  return FS_REELS.map((set) => ({ id: set.id, name: set.name, strips: REEL_SETS[set.id], chance: set.weights[level] / total, rChance: set.opens[level] / 10000 }));
}

// Draws the reel set for a free spin on `level`. `random` returns a number from 0 up to 1.
function drawFsReels(level, random = Math.random) {
  const sets = fsReels(level);
  let pick = random();
  for (const set of sets) {
    if (pick < set.chance) return set;
    pick -= set.chance;
  }
  return sets.find((set) => set.chance > 0) || sets[0];
}

// Strips of a mode: the base reels, or the first free spins set.
function stripsFor(level) {
  return level ? REEL_SETS[FS_REELS[0].id] : REEL_SETS.base;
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
  BASE_REELS,
  baseReels,
  drawBaseReels,
  BUY_BONUS,
  MODES,
  REEL_SETS,
  REEL_STRIPS,
  modeFor,
  stripsFor,
  FS_REELS,
  fsReels,
  drawFsReels,
};
