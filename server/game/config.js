'use strict';

// Game definition for the default 5x3 slot. Everything the math depends on lives here.

const REELS = 5;
const ROWS = 3;

const WILD = 'WILD';

// Display names. The client loads art from assets/symbols/<id in lowercase>.png.
// BONUS and CASH art exists too, but they belong to features and are not on the reels yet.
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
};

// Payouts as multiples of the line bet, indexed by count of matching symbols (3, 4, 5).
const PAYTABLE = {
  J: { 3: 5, 4: 15, 5: 50 },
  Q: { 3: 5, 4: 15, 5: 50 },
  K: { 3: 10, 4: 20, 5: 75 },
  A: { 3: 10, 4: 20, 5: 75 },
  BOSS: { 3: 15, 4: 40, 5: 150 },
  SOLDIER: { 3: 20, 4: 60, 5: 200 },
  ARCHITECT: { 3: 25, 4: 75, 5: 250 },
  HACKER: { 3: 25, 4: 100, 5: 400 },
  AGENT: { 3: 50, 4: 200, 5: 1000 },
  WILD: { 3: 50, 4: 200, 5: 1000 },
};

// How many of each symbol sit on a reel strip. Same strip layout on every reel for now.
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

function buildStrip(counts, seed) {
  const strip = [];
  for (const [symbol, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i++) strip.push(symbol);
  }
  const rand = mulberry32(seed);
  for (let i = strip.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  return strip;
}

const REEL_STRIPS = Array.from({ length: REELS }, (_, i) => buildStrip(STRIP_COUNTS, 1000 + i));

module.exports = {
  REELS,
  ROWS,
  WILD,
  SYMBOLS,
  PAYTABLE,
  STRIP_COUNTS,
  PAYLINES,
  BETS,
  DEFAULT_BET,
  START_BALANCE,
  REEL_STRIPS,
};
