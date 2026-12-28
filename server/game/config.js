'use strict';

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

// How many of each symbol sit on a reel strip. Same strip layout on every reel for now.
// The scatter is added separately, see SCATTERS_PER_REEL.
const STRIP_COUNTS = {
  J: 6,
  Q: 6,
  K: 5,
  A: 5,
  BOSS: 5,
  SOLDIER: 4,
  ARCHITECT: 4,
  HACKER: 3,
  AGENT: 2,
  WILD: 3,
};

// Scatters (BONUS) on each reel's strip. They pay nothing themselves and only count
// towards free spins. This is the main dial for how often the feature triggers.
const SCATTERS_PER_REEL = [2, 1, 2, 1, 2];

// Free spins levels that use different scatter placement from the line above.
// On level 3 the scatter appears only on reels 1, 3 and 5.
const SCATTERS_PER_REEL_BY_LEVEL = {
  3: [2, 0, 2, 0, 2],
};

// Multiplier symbols (CASH) on each reel's strip during free spins. They pay nothing,
// do not form lines and wilds do not stand in for them. Each one lands with a value
// drawn from MULTIPLIER_VALUES ([value, weight]; a higher weight is more likely).
const MULTIPLIERS_PER_REEL = [1, 1, 1, 1, 1];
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

// Small seeded PRNG, used only to lay out the strips the same way on every boot.
// Spin outcomes use crypto randomness (see engine.js).
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shuffles the regular symbols, then drops the scatters in evenly spaced so that the
// 3-row window can never show two of them on one reel.
function buildStrip(counts, scatters, seed) {
  const strip = [];
  for (const [symbol, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i++) strip.push(symbol);
  }
  const rand = mulberry32(seed);
  for (let i = strip.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  const offset = Math.floor(rand() * strip.length);
  const spacing = Math.floor(strip.length / Math.max(scatters, 1));
  for (let i = scatters - 1; i >= 0; i--) {
    strip.splice((offset % spacing) + i * spacing, 0, SCATTER);
  }
  return strip;
}

const buildStrips = (scatters, multipliers, seed) =>
  Array.from({ length: REELS }, (_, i) =>
    buildStrip({ ...STRIP_COUNTS, [MULTIPLIER]: multipliers[i] }, scatters[i], seed + i));

// Base game strips: no multiplier symbols.
const REEL_STRIPS = buildStrips(SCATTERS_PER_REEL, [0, 0, 0, 0, 0], 1000);

// One set per free spins level.
const FREE_SPIN_STRIPS = {};
for (let level = 1; level <= FREE_SPINS.levels; level++) {
  const scatters = SCATTERS_PER_REEL_BY_LEVEL[level] || SCATTERS_PER_REEL;
  FREE_SPIN_STRIPS[level] = buildStrips(scatters, MULTIPLIERS_PER_REEL, 2000);
}

// level 0 or undefined = base game.
function stripsFor(level) {
  return FREE_SPIN_STRIPS[level] || REEL_STRIPS;
}

module.exports = {
  REELS,
  ROWS,
  WILD,
  SCATTER,
  MULTIPLIER,
  SYMBOLS,
  PAYTABLE,
  STRIP_COUNTS,
  SCATTERS_PER_REEL,
  SCATTERS_PER_REEL_BY_LEVEL,
  MULTIPLIERS_PER_REEL,
  MULTIPLIER_VALUES,
  PAYLINES,
  BETS,
  DEFAULT_BET,
  START_BALANCE,
  FREE_SPINS,
  REEL_STRIPS,
  stripsFor,
};
