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
  // Reel 1 (45 symbols)
  [
    'Q', 'BOSS', 'BOSS', 'AGENT', 'ARCHITECT', 'A', 'A', 'SOLDIER',
    'BONUS', 'ARCHITECT', 'K', 'J', 'HACKER', 'BOSS', 'Q', 'SOLDIER',
    'K', 'A', 'J', 'AGENT', 'SOLDIER', 'WILD', 'Q', 'ARCHITECT',
    'A', 'K', 'Q', 'Q', 'J', 'HACKER', 'BONUS', 'K',
    'WILD', 'J', 'A', 'BOSS', 'BOSS', 'J', 'Q', 'K',
    'J', 'HACKER', 'SOLDIER', 'WILD', 'ARCHITECT',
  ],
  // Reel 2 (44 symbols)
  [
    'BONUS', 'A', 'SOLDIER', 'Q', 'A', 'K', 'J', 'ARCHITECT',
    'J', 'BOSS', 'WILD', 'AGENT', 'A', 'WILD', 'K', 'Q',
    'A', 'Q', 'J', 'Q', 'AGENT', 'ARCHITECT', 'HACKER', 'K',
    'ARCHITECT', 'SOLDIER', 'ARCHITECT', 'SOLDIER', 'HACKER', 'BOSS', 'K', 'A',
    'J', 'J', 'WILD', 'BOSS', 'SOLDIER', 'BOSS', 'HACKER', 'BOSS',
    'K', 'J', 'Q', 'Q',
  ],
  // Reel 3 (45 symbols)
  [
    'BOSS', 'SOLDIER', 'BONUS', 'HACKER', 'A', 'ARCHITECT', 'A', 'AGENT',
    'HACKER', 'Q', 'BOSS', 'HACKER', 'J', 'AGENT', 'J', 'WILD',
    'K', 'ARCHITECT', 'Q', 'WILD', 'Q', 'K', 'WILD', 'Q',
    'BONUS', 'J', 'ARCHITECT', 'ARCHITECT', 'J', 'SOLDIER', 'Q', 'BOSS',
    'J', 'K', 'SOLDIER', 'J', 'SOLDIER', 'Q', 'K', 'BOSS',
    'A', 'K', 'A', 'BOSS', 'A',
  ],
  // Reel 4 (44 symbols)
  [
    'J', 'BOSS', 'Q', 'J', 'WILD', 'K', 'BOSS', 'A',
    'AGENT', 'J', 'BOSS', 'A', 'J', 'K', 'K', 'BOSS',
    'WILD', 'J', 'A', 'HACKER', 'ARCHITECT', 'A', 'BONUS', 'Q',
    'Q', 'BOSS', 'AGENT', 'SOLDIER', 'SOLDIER', 'SOLDIER', 'ARCHITECT', 'Q',
    'SOLDIER', 'Q', 'J', 'ARCHITECT', 'HACKER', 'K', 'ARCHITECT', 'A',
    'WILD', 'HACKER', 'Q', 'K',
  ],
  // Reel 5 (45 symbols)
  [
    'AGENT', 'A', 'ARCHITECT', 'J', 'BOSS', 'SOLDIER', 'WILD', 'ARCHITECT',
    'K', 'BONUS', 'Q', 'SOLDIER', 'WILD', 'K', 'J', 'K',
    'A', 'K', 'BOSS', 'AGENT', 'J', 'WILD', 'HACKER', 'ARCHITECT',
    'BOSS', 'Q', 'ARCHITECT', 'J', 'J', 'HACKER', 'Q', 'BONUS',
    'HACKER', 'SOLDIER', 'Q', 'SOLDIER', 'K', 'BOSS', 'A', 'J',
    'A', 'BOSS', 'A', 'Q', 'Q',
  ],
];

// Free spins level 1.
const fs1 = [
  // Reel 1 (46 symbols)
  [
    'BOSS', 'HACKER', 'AGENT', 'Q', 'WILD', 'J', 'HACKER', 'J',
    'A', 'SOLDIER', 'Q', 'K', 'SOLDIER', 'ARCHITECT', 'J', 'SOLDIER',
    'ARCHITECT', 'WILD', 'BONUS', 'A', 'BOSS', 'AGENT', 'SOLDIER', 'ARCHITECT',
    'BOSS', 'K', 'J', 'Q', 'ARCHITECT', 'Q', 'K', 'A',
    'A', 'K', 'J', 'Q', 'HACKER', 'K', 'BOSS', 'A',
    'WILD', 'BONUS', 'J', 'BOSS', 'Q', 'CASH',
  ],
  // Reel 2 (45 symbols)
  [
    'BOSS', 'Q', 'AGENT', 'SOLDIER', 'J', 'A', 'HACKER', 'ARCHITECT',
    'A', 'K', 'Q', 'J', 'HACKER', 'A', 'SOLDIER', 'K',
    'WILD', 'Q', 'ARCHITECT', 'CASH', 'ARCHITECT', 'Q', 'WILD', 'WILD',
    'SOLDIER', 'BOSS', 'SOLDIER', 'K', 'ARCHITECT', 'Q', 'BOSS', 'BOSS',
    'AGENT', 'J', 'HACKER', 'J', 'K', 'Q', 'K', 'J',
    'BOSS', 'A', 'A', 'BONUS', 'J',
  ],
  // Reel 3 (46 symbols)
  [
    'BOSS', 'BOSS', 'BOSS', 'WILD', 'J', 'ARCHITECT', 'A', 'K',
    'K', 'A', 'WILD', 'K', 'Q', 'HACKER', 'J', 'CASH',
    'Q', 'J', 'J', 'BONUS', 'Q', 'SOLDIER', 'Q', 'AGENT',
    'SOLDIER', 'A', 'A', 'SOLDIER', 'A', 'Q', 'ARCHITECT', 'SOLDIER',
    'AGENT', 'K', 'ARCHITECT', 'J', 'BOSS', 'BOSS', 'J', 'ARCHITECT',
    'HACKER', 'Q', 'BONUS', 'HACKER', 'WILD', 'K',
  ],
  // Reel 4 (45 symbols)
  [
    'HACKER', 'J', 'ARCHITECT', 'J', 'Q', 'K', 'BOSS', 'BOSS',
    'ARCHITECT', 'BOSS', 'A', 'K', 'BOSS', 'K', 'SOLDIER', 'SOLDIER',
    'SOLDIER', 'Q', 'HACKER', 'K', 'SOLDIER', 'K', 'ARCHITECT', 'Q',
    'AGENT', 'ARCHITECT', 'WILD', 'HACKER', 'Q', 'Q', 'WILD', 'BONUS',
    'J', 'AGENT', 'J', 'A', 'Q', 'A', 'BOSS', 'CASH',
    'J', 'A', 'J', 'WILD', 'A',
  ],
  // Reel 5 (46 symbols)
  [
    'J', 'WILD', 'K', 'HACKER', 'Q', 'WILD', 'BOSS', 'ARCHITECT',
    'K', 'SOLDIER', 'HACKER', 'J', 'A', 'J', 'Q', 'J',
    'HACKER', 'AGENT', 'BONUS', 'BOSS', 'A', 'BOSS', 'K', 'BOSS',
    'A', 'A', 'Q', 'Q', 'K', 'CASH', 'J', 'ARCHITECT',
    'SOLDIER', 'A', 'ARCHITECT', 'Q', 'SOLDIER', 'Q', 'BOSS', 'J',
    'WILD', 'BONUS', 'SOLDIER', 'AGENT', 'ARCHITECT', 'K',
  ],
];

// Free spins level 2.
const fs2 = [
  // Reel 1 (46 symbols)
  [
    'BOSS', 'HACKER', 'AGENT', 'Q', 'WILD', 'J', 'HACKER', 'J',
    'A', 'SOLDIER', 'Q', 'K', 'SOLDIER', 'ARCHITECT', 'J', 'SOLDIER',
    'ARCHITECT', 'WILD', 'BONUS', 'A', 'BOSS', 'AGENT', 'SOLDIER', 'ARCHITECT',
    'BOSS', 'K', 'J', 'Q', 'ARCHITECT', 'Q', 'K', 'A',
    'A', 'K', 'J', 'Q', 'HACKER', 'K', 'BOSS', 'A',
    'WILD', 'BONUS', 'J', 'BOSS', 'Q', 'CASH',
  ],
  // Reel 2 (45 symbols)
  [
    'BOSS', 'Q', 'AGENT', 'SOLDIER', 'J', 'A', 'HACKER', 'ARCHITECT',
    'A', 'K', 'Q', 'J', 'HACKER', 'A', 'SOLDIER', 'K',
    'WILD', 'Q', 'ARCHITECT', 'CASH', 'ARCHITECT', 'Q', 'WILD', 'WILD',
    'SOLDIER', 'BOSS', 'SOLDIER', 'K', 'ARCHITECT', 'Q', 'BOSS', 'BOSS',
    'AGENT', 'J', 'HACKER', 'J', 'K', 'Q', 'K', 'J',
    'BOSS', 'A', 'A', 'BONUS', 'J',
  ],
  // Reel 3 (46 symbols)
  [
    'BOSS', 'BOSS', 'BOSS', 'WILD', 'J', 'ARCHITECT', 'A', 'K',
    'K', 'A', 'WILD', 'K', 'Q', 'HACKER', 'J', 'CASH',
    'Q', 'J', 'J', 'BONUS', 'Q', 'SOLDIER', 'Q', 'AGENT',
    'SOLDIER', 'A', 'A', 'SOLDIER', 'A', 'Q', 'ARCHITECT', 'SOLDIER',
    'AGENT', 'K', 'ARCHITECT', 'J', 'BOSS', 'BOSS', 'J', 'ARCHITECT',
    'HACKER', 'Q', 'BONUS', 'HACKER', 'WILD', 'K',
  ],
  // Reel 4 (45 symbols)
  [
    'HACKER', 'J', 'ARCHITECT', 'J', 'Q', 'K', 'BOSS', 'BOSS',
    'ARCHITECT', 'BOSS', 'A', 'K', 'BOSS', 'K', 'SOLDIER', 'SOLDIER',
    'SOLDIER', 'Q', 'HACKER', 'K', 'SOLDIER', 'K', 'ARCHITECT', 'Q',
    'AGENT', 'ARCHITECT', 'WILD', 'HACKER', 'Q', 'Q', 'WILD', 'BONUS',
    'J', 'AGENT', 'J', 'A', 'Q', 'A', 'BOSS', 'CASH',
    'J', 'A', 'J', 'WILD', 'A',
  ],
  // Reel 5 (46 symbols)
  [
    'J', 'WILD', 'K', 'HACKER', 'Q', 'WILD', 'BOSS', 'ARCHITECT',
    'K', 'SOLDIER', 'HACKER', 'J', 'A', 'J', 'Q', 'J',
    'HACKER', 'AGENT', 'BONUS', 'BOSS', 'A', 'BOSS', 'K', 'BOSS',
    'A', 'A', 'Q', 'Q', 'K', 'CASH', 'J', 'ARCHITECT',
    'SOLDIER', 'A', 'ARCHITECT', 'Q', 'SOLDIER', 'Q', 'BOSS', 'J',
    'WILD', 'BONUS', 'SOLDIER', 'AGENT', 'ARCHITECT', 'K',
  ],
];

// Free spins level 3. Scatters (BONUS) only on reels 1, 3 and 5.
const fs3 = [
  // Reel 1 (46 symbols)
  [
    'BOSS', 'HACKER', 'AGENT', 'Q', 'WILD', 'J', 'HACKER', 'J',
    'A', 'SOLDIER', 'Q', 'K', 'SOLDIER', 'ARCHITECT', 'J', 'SOLDIER',
    'ARCHITECT', 'WILD', 'BONUS', 'A', 'BOSS', 'AGENT', 'SOLDIER', 'ARCHITECT',
    'BOSS', 'K', 'J', 'Q', 'ARCHITECT', 'Q', 'K', 'A',
    'A', 'K', 'J', 'Q', 'HACKER', 'K', 'BOSS', 'A',
    'WILD', 'BONUS', 'J', 'BOSS', 'Q', 'CASH',
  ],
  // Reel 2 (44 symbols)
  [
    'BOSS', 'Q', 'AGENT', 'SOLDIER', 'J', 'A', 'HACKER', 'ARCHITECT',
    'A', 'K', 'Q', 'J', 'HACKER', 'A', 'SOLDIER', 'K',
    'WILD', 'Q', 'ARCHITECT', 'CASH', 'ARCHITECT', 'Q', 'WILD', 'WILD',
    'SOLDIER', 'BOSS', 'SOLDIER', 'K', 'ARCHITECT', 'Q', 'BOSS', 'BOSS',
    'AGENT', 'J', 'HACKER', 'J', 'K', 'Q', 'K', 'J',
    'BOSS', 'A', 'A', 'J',
  ],
  // Reel 3 (46 symbols)
  [
    'BOSS', 'BOSS', 'BOSS', 'WILD', 'J', 'ARCHITECT', 'A', 'K',
    'K', 'A', 'WILD', 'K', 'Q', 'HACKER', 'J', 'CASH',
    'Q', 'J', 'J', 'BONUS', 'Q', 'SOLDIER', 'Q', 'AGENT',
    'SOLDIER', 'A', 'A', 'SOLDIER', 'A', 'Q', 'ARCHITECT', 'SOLDIER',
    'AGENT', 'K', 'ARCHITECT', 'J', 'BOSS', 'BOSS', 'J', 'ARCHITECT',
    'HACKER', 'Q', 'BONUS', 'HACKER', 'WILD', 'K',
  ],
  // Reel 4 (44 symbols)
  [
    'HACKER', 'J', 'ARCHITECT', 'J', 'Q', 'K', 'BOSS', 'BOSS',
    'ARCHITECT', 'BOSS', 'A', 'K', 'BOSS', 'K', 'SOLDIER', 'SOLDIER',
    'SOLDIER', 'Q', 'HACKER', 'K', 'SOLDIER', 'K', 'ARCHITECT', 'Q',
    'AGENT', 'ARCHITECT', 'WILD', 'HACKER', 'Q', 'Q', 'WILD', 'J',
    'AGENT', 'J', 'A', 'Q', 'A', 'BOSS', 'CASH', 'J',
    'A', 'J', 'WILD', 'A',
  ],
  // Reel 5 (46 symbols)
  [
    'J', 'WILD', 'K', 'HACKER', 'Q', 'WILD', 'BOSS', 'ARCHITECT',
    'K', 'SOLDIER', 'HACKER', 'J', 'A', 'J', 'Q', 'J',
    'HACKER', 'AGENT', 'BONUS', 'BOSS', 'A', 'BOSS', 'K', 'BOSS',
    'A', 'A', 'Q', 'Q', 'K', 'CASH', 'J', 'ARCHITECT',
    'SOLDIER', 'A', 'ARCHITECT', 'Q', 'SOLDIER', 'Q', 'BOSS', 'J',
    'WILD', 'BONUS', 'SOLDIER', 'AGENT', 'ARCHITECT', 'K',
  ],
];

module.exports = { base, fs1, fs2, fs3 };
