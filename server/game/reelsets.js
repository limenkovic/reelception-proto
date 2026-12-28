'use strict';

// Reel strips, one set per game mode, edited by hand when tuning the math. Each mode
// has its own copy, so changing one never affects another.
//
// A set is five reels, left to right. A reel is the list of symbols on its strip, top
// to bottom; it wraps around, and a spin shows three neighbouring symbols. Reels in a
// set may have different lengths.
//
// Rules the game relies on (checked by the tests):
//   - only symbols named in config.SYMBOLS
//   - BONUS (scatter) at least three positions apart on a reel, counting the wrap, so
//     the window never shows two on one reel
//   - CASH (multiplier symbol) only in the free spins sets

// Base game. No multiplier symbols.
const base = [
  // Reel 1 (48 symbols)
  [
    'Q', 'A', 'WILD', 'A', 'Q', 'AGENT', 'Q', 'J',
    'ARCHITECT', 'SOLDIER', 'WILD', 'K', 'BOSS', 'J', 'Q', 'J',
    'BONUS', 'HACKER', 'K', 'A', 'K', 'K', 'J', 'WILD',
    'K', 'J', 'BOSS', 'K', 'Q', 'Q', 'BOSS', 'J',
    'HACKER', 'Q', 'A', 'J', 'K', 'A', 'A', 'J',
    'BONUS', 'Q', 'K', 'J', 'WILD', 'A', 'ARCHITECT', 'SOLDIER',
  ],
  // Reel 2 (48 symbols)
  [
    'J', 'J', 'WILD', 'SOLDIER', 'BONUS', 'BOSS', 'J', 'A',
    'K', 'ARCHITECT', 'K', 'A', 'J', 'K', 'A', 'WILD',
    'J', 'A', 'J', 'Q', 'A', 'HACKER', 'Q', 'J',
    'K', 'J', 'J', 'Q', 'WILD', 'K', 'K', 'Q',
    'ARCHITECT', 'Q', 'Q', 'AGENT', 'J', 'K', 'SOLDIER', 'A',
    'K', 'Q', 'HACKER', 'A', 'WILD', 'BOSS', 'BOSS', 'Q',
  ],
  // Reel 3 (48 symbols)
  [
    'J', 'Q', 'K', 'J', 'K', 'ARCHITECT', 'Q', 'A',
    'J', 'ARCHITECT', 'WILD', 'K', 'J', 'Q', 'J', 'Q',
    'BONUS', 'Q', 'WILD', 'K', 'K', 'K', 'K', 'J',
    'BOSS', 'Q', 'AGENT', 'HACKER', 'BOSS', 'WILD', 'A', 'A',
    'Q', 'Q', 'K', 'BOSS', 'A', 'J', 'SOLDIER', 'WILD',
    'BONUS', 'A', 'A', 'J', 'A', 'J', 'SOLDIER', 'HACKER',
  ],
  // Reel 4 (45 symbols)
  [
    'BOSS', 'Q', 'SOLDIER', 'SOLDIER', 'J', 'K', 'A', 'K',
    'J', 'ARCHITECT', 'J', 'A', 'J', 'A', 'Q', 'Q',
    'Q', 'A', 'A', 'AGENT', 'J', 'Q', 'BOSS', 'J',
    'J', 'BONUS', 'K', 'J', 'K', 'HACKER', 'J', 'A',
    'HACKER', 'K', 'J', 'BOSS', 'ARCHITECT', 'Q', 'A', 'Q',
    'K', 'Q', 'K', 'K', 'WILD',
  ],
  // Reel 5 (45 symbols)
  [
    'BOSS', 'K', 'SOLDIER', 'K', 'Q', 'A', 'J', 'A',
    'K', 'HACKER', 'J', 'Q', 'J', 'BOSS', 'A', 'Q',
    'ARCHITECT', 'J', 'Q', 'BONUS', 'J', 'ARCHITECT', 'A', 'K',
    'Q', 'Q', 'BOSS', 'Q', 'SOLDIER', 'K', 'J', 'K',
    'A', 'A', 'J', 'J', 'WILD', 'A', 'K', 'AGENT',
    'HACKER', 'BONUS', 'J', 'Q', 'K',
  ],
];

// Free spins level 1. Scatters (BONUS) on every reel.
const fs1 = [
  // Reel 1 (49 symbols)
  [
    'K', 'BONUS', 'BOSS', 'Q', 'J', 'J', 'K', 'J',
    'J', 'Q', 'Q', 'A', 'Q', 'BONUS', 'Q', 'Q',
    'J', 'J', 'J', 'Q', 'Q', 'ARCHITECT', 'Q', 'A',
    'J', 'BONUS', 'Q', 'Q', 'K', 'J', 'J', 'K',
    'J', 'J', 'Q', 'Q', 'J', 'BONUS', 'SOLDIER', 'J',
    'J', 'J', 'Q', 'Q', 'HACKER', 'J', 'Q', 'J',
    'AGENT',
  ],
  // Reel 2 (49 symbols)
  [
    'Q', 'J', 'J', 'HACKER', 'J', 'J', 'J', 'K',
    'BONUS', 'Q', 'J', 'WILD', 'K', 'K', 'K', 'Q',
    'Q', 'J', 'Q', 'BOSS', 'Q', 'J', 'J', 'J',
    'BONUS', 'J', 'A', 'Q', 'J', 'SOLDIER', 'J', 'Q',
    'J', 'Q', 'Q', 'J', 'Q', 'ARCHITECT', 'J', 'J',
    'BONUS', 'AGENT', 'Q', 'Q', 'Q', 'J', 'Q', 'A',
    'Q',
  ],
  // Reel 3 (50 symbols)
  [
    'Q', 'J', 'J', 'BONUS', 'J', 'Q', 'Q', 'J',
    'Q', 'Q', 'Q', 'Q', 'J', 'WILD', 'Q', 'BONUS',
    'J', 'K', 'AGENT', 'J', 'J', 'J', 'Q', 'Q',
    'K', 'J', 'J', 'BONUS', 'Q', 'Q', 'HACKER', 'Q',
    'J', 'J', 'K', 'A', 'SOLDIER', 'Q', 'J', 'BONUS',
    'J', 'J', 'A', 'Q', 'K', 'Q', 'J', 'J',
    'ARCHITECT', 'BOSS',
  ],
  // Reel 4 (49 symbols)
  [
    'AGENT', 'AGENT', 'SOLDIER', 'ARCHITECT', 'ARCHITECT', 'BONUS', 'K', 'HACKER',
    'Q', 'Q', 'BOSS', 'BOSS', 'A', 'J', 'SOLDIER', 'AGENT',
    'SOLDIER', 'A', 'K', 'BOSS', 'BOSS', 'BONUS', 'J', 'J',
    'HACKER', 'Q', 'A', 'K', 'Q', 'J', 'ARCHITECT', 'A',
    'K', 'K', 'ARCHITECT', 'SOLDIER', 'HACKER', 'BONUS', 'J', 'HACKER',
    'A', 'J', 'A', 'Q', 'Q', 'BOSS', 'SOLDIER', 'CASH',
    'K',
  ],
  // Reel 5 (51 symbols)
  [
    'CASH', 'Q', 'AGENT', 'Q', 'ARCHITECT', 'A', 'J', 'J',
    'HACKER', 'BONUS', 'HACKER', 'BOSS', 'SOLDIER', 'AGENT', 'SOLDIER', 'K',
    'K', 'J', 'BOSS', 'SOLDIER', 'J', 'BONUS', 'A', 'HACKER',
    'HACKER', 'J', 'SOLDIER', 'Q', 'Q', 'K', 'ARCHITECT', 'K',
    'Q', 'BONUS', 'ARCHITECT', 'BOSS', 'A', 'BOSS', 'Q', 'A',
    'AGENT', 'K', 'SOLDIER', 'J', 'K', 'BONUS', 'A', 'ARCHITECT',
    'A', 'BOSS', 'K',
  ],
];

// Free spins level 2. Scatters (BONUS) only on reels 1, 3 and 5.
const fs2 = [
  // Reel 1 (47 symbols)
  [
    'Q', 'K', 'J', 'BONUS', 'Q', 'K', 'CASH', 'K',
    'A', 'K', 'J', 'K', 'Q', 'Q', 'BOSS', 'J',
    'ARCHITECT', 'SOLDIER', 'ARCHITECT', 'A', 'Q', 'CASH', 'J', 'AGENT',
    'A', 'A', 'BOSS', 'BONUS', 'Q', 'J', 'J', 'J',
    'K', 'J', 'J', 'A', 'CASH', 'Q', 'Q', 'HACKER',
    'Q', 'SOLDIER', 'K', 'J', 'J', 'Q', 'A',
  ],
  // Reel 2 (45 symbols)
  [
    'CASH', 'SOLDIER', 'ARCHITECT', 'A', 'Q', 'K', 'J', 'A',
    'J', 'ARCHITECT', 'A', 'K', 'K', 'Q', 'Q', 'CASH',
    'K', 'J', 'J', 'BOSS', 'A', 'Q', 'J', 'Q',
    'K', 'Q', 'Q', 'A', 'BOSS', 'J', 'CASH', 'Q',
    'J', 'J', 'Q', 'SOLDIER', 'K', 'Q', 'J', 'AGENT',
    'A', 'J', 'J', 'HACKER', 'K',
  ],
  // Reel 3 (48 symbols)
  [
    'CASH', 'Q', 'A', 'K', 'K', 'J', 'SOLDIER', 'K',
    'J', 'Q', 'Q', 'Q', 'J', 'BOSS', 'Q', 'K',
    'CASH', 'AGENT', 'A', 'K', 'WILD', 'Q', 'BONUS', 'A',
    'J', 'Q', 'A', 'J', 'ARCHITECT', 'SOLDIER', 'HACKER', 'J',
    'CASH', 'J', 'ARCHITECT', 'Q', 'J', 'A', 'K', 'J',
    'K', 'Q', 'Q', 'J', 'A', 'BONUS', 'J', 'BOSS',
  ],
  // Reel 4 (48 symbols)
  [
    'Q', 'K', 'K', 'Q', 'HACKER', 'ARCHITECT', 'CASH', 'SOLDIER',
    'AGENT', 'A', 'ARCHITECT', 'J', 'SOLDIER', 'BOSS', 'ARCHITECT', 'Q',
    'J', 'SOLDIER', 'HACKER', 'J', 'SOLDIER', 'A', 'CASH', 'BOSS',
    'A', 'K', 'Q', 'K', 'BOSS', 'K', 'AGENT', 'SOLDIER',
    'Q', 'A', 'K', 'HACKER', 'BOSS', 'A', 'CASH', 'A',
    'HACKER', 'ARCHITECT', 'J', 'AGENT', 'BOSS', 'Q', 'J', 'J',
  ],
  // Reel 5 (51 symbols)
  [
    'Q', 'BOSS', 'Q', 'ARCHITECT', 'CASH', 'K', 'K', 'HACKER',
    'K', 'Q', 'K', 'A', 'J', 'SOLDIER', 'SOLDIER', 'ARCHITECT',
    'CASH', 'BONUS', 'BOSS', 'BOSS', 'A', 'A', 'J', 'ARCHITECT',
    'SOLDIER', 'J', 'SOLDIER', 'K', 'CASH', 'AGENT', 'Q', 'AGENT',
    'A', 'ARCHITECT', 'HACKER', 'A', 'SOLDIER', 'HACKER', 'J', 'AGENT',
    'CASH', 'J', 'BONUS', 'A', 'Q', 'BOSS', 'BOSS', 'Q',
    'HACKER', 'K', 'J',
  ],
];

// Free spins level 3. Scatters (BONUS) only on reel 3.
const fs3 = [
  // Reel 1 (45 symbols)
  [
    'BOSS', 'A', 'A', 'A', 'J', 'SOLDIER', 'Q', 'K',
    'J', 'J', 'BOSS', 'A', 'Q', 'J', 'AGENT', 'SOLDIER',
    'SOLDIER', 'Q', 'Q', 'Q', 'BOSS', 'K', 'K', 'A',
    'Q', 'K', 'ARCHITECT', 'HACKER', 'K', 'AGENT', 'Q', 'J',
    'Q', 'J', 'K', 'BOSS', 'HACKER', 'K', 'ARCHITECT', 'J',
    'A', 'A', 'ARCHITECT', 'SOLDIER', 'J',
  ],
  // Reel 2 (45 symbols)
  [
    'Q', 'AGENT', 'K', 'ARCHITECT', 'HACKER', 'AGENT', 'SOLDIER', 'ARCHITECT',
    'AGENT', 'AGENT', 'HACKER', 'J', 'SOLDIER', 'SOLDIER', 'K', 'SOLDIER',
    'A', 'J', 'A', 'ARCHITECT', 'Q', 'J', 'HACKER', 'HACKER',
    'AGENT', 'HACKER', 'Q', 'ARCHITECT', 'SOLDIER', 'J', 'K', 'BOSS',
    'K', 'SOLDIER', 'Q', 'BOSS', 'BOSS', 'BOSS', 'ARCHITECT', 'A',
    'BOSS', 'BOSS', 'ARCHITECT', 'A', 'BOSS',
  ],
  // Reel 3 (52 symbols)
  [
    'K', 'BOSS', 'A', 'K', 'J', 'J', 'HACKER', 'Q',
    'Q', 'SOLDIER', 'WILD', 'A', 'Q', 'WILD', 'WILD', 'BOSS',
    'HACKER', 'K', 'Q', 'Q', 'BOSS', 'SOLDIER', 'BOSS', 'WILD',
    'A', 'J', 'ARCHITECT', 'BONUS', 'SOLDIER', 'SOLDIER', 'AGENT', 'J',
    'J', 'ARCHITECT', 'A', 'ARCHITECT', 'A', 'Q', 'Q', 'J',
    'A', 'K', 'J', 'K', 'Q', 'J', 'WILD', 'WILD',
    'K', 'K', 'A', 'AGENT',
  ],
  // Reel 4 (51 symbols)
  [
    'HACKER', 'ARCHITECT', 'HACKER', 'HACKER', 'K', 'Q', 'BOSS', 'Q',
    'ARCHITECT', 'AGENT', 'Q', 'SOLDIER', 'BOSS', 'AGENT', 'A', 'BOSS',
    'WILD', 'ARCHITECT', 'J', 'K', 'K', 'AGENT', 'J', 'WILD',
    'HACKER', 'WILD', 'BOSS', 'K', 'AGENT', 'BOSS', 'SOLDIER', 'SOLDIER',
    'BOSS', 'SOLDIER', 'SOLDIER', 'ARCHITECT', 'WILD', 'A', 'SOLDIER', 'AGENT',
    'ARCHITECT', 'BOSS', 'WILD', 'HACKER', 'WILD', 'A', 'ARCHITECT', 'J',
    'Q', 'A', 'J',
  ],
  // Reel 5 (50 symbols)
  [
    'BOSS', 'HACKER', 'BOSS', 'Q', 'A', 'K', 'Q', 'Q',
    'A', 'Q', 'BOSS', 'J', 'ARCHITECT', 'ARCHITECT', 'Q', 'J',
    'K', 'K', 'A', 'K', 'K', 'Q', 'WILD', 'A',
    'SOLDIER', 'ARCHITECT', 'SOLDIER', 'AGENT', 'A', 'Q', 'WILD', 'J',
    'SOLDIER', 'J', 'AGENT', 'WILD', 'Q', 'BOSS', 'WILD', 'WILD',
    'K', 'SOLDIER', 'J', 'J', 'HACKER', 'J', 'J', 'K',
    'A', 'A',
  ],
];

module.exports = { base, fs1, fs2, fs3 };
