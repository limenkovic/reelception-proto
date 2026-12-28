'use strict';

// Game definition for the default 5x3 slot. Everything the math depends on lives here.

const REELS = 5;
const ROWS = 3;

const WILD = 'WILD';

// Display info is sent to the client; the client never decides outcomes.
const SYMBOLS = {
  CHERRY: { glyph: '🍒', name: 'Cherry' },
  LEMON: { glyph: '🍋', name: 'Lemon' },
  ORANGE: { glyph: '🍊', name: 'Orange' },
  PLUM: { glyph: '🍇', name: 'Plum' },
  BELL: { glyph: '🔔', name: 'Bell' },
  DIAMOND: { glyph: '💎', name: 'Diamond' },
  SEVEN: { glyph: '7️⃣', name: 'Seven' },
  WILD: { glyph: '⭐', name: 'Wild' },
};

// Payouts as multiples of the line bet, indexed by count of matching symbols (3, 4, 5).
const PAYTABLE = {
  CHERRY: { 3: 5, 4: 15, 5: 50 },
  LEMON: { 3: 5, 4: 15, 5: 50 },
  ORANGE: { 3: 10, 4: 25, 5: 75 },
  PLUM: { 3: 10, 4: 25, 5: 75 },
  BELL: { 3: 15, 4: 40, 5: 150 },
  DIAMOND: { 3: 25, 4: 100, 5: 300 },
  SEVEN: { 3: 40, 4: 200, 5: 1000 },
  WILD: { 3: 100, 4: 500, 5: 2000 },
};

// How many of each symbol sit on a reel strip. Same strip layout on every reel for now.
const STRIP_COUNTS = {
  CHERRY: 6,
  LEMON: 6,
  ORANGE: 5,
  PLUM: 5,
  BELL: 4,
  DIAMOND: 3,
  SEVEN: 2,
  WILD: 2,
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

// Total bet options in credits. Must be divisible by the number of paylines.
const BETS = [10, 20, 50, 100, 200];
const DEFAULT_BET = 10;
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
