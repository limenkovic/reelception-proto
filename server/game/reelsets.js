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
  // Reel 1 (66 symbols)
  [
    'A', 'HACKER', 'Q', 'SOLDIER', 'J', 'J', 'K', 'A',
    'Q', 'AGENT', 'Q', 'ARCHITECT', 'A', 'A', 'Q', 'BOSS',
    'Q', 'K', 'HACKER', 'K', 'A', 'WILD', 'ARCHITECT', 'Q',
    'J', 'BONUS', 'J', 'BOSS', 'Q', 'J', 'J', 'Q',
    'K', 'Q', 'K', 'Q', 'HACKER', 'K', 'K', 'A',
    'ARCHITECT', 'J', 'J', 'K', 'A', 'BOSS', 'A', 'WILD',
    'Q', 'J', 'J', 'K', 'K', 'A', 'J', 'K',
    'A', 'AGENT', 'J', 'Q', 'K', 'J', 'SOLDIER', 'A',
    'SOLDIER', 'BOSS',
  ],
  // Reel 2 (68 symbols)
  [
    'J', 'Q', 'Q', 'A', 'A', 'K', 'K', 'J',
    'Q', 'J', 'K', 'K', 'Q', 'A', 'SOLDIER', 'BOSS',
    'ARCHITECT', 'J', 'J', 'J', 'BONUS', 'J', 'A', 'A',
    'K', 'Q', 'A', 'K', 'BOSS', 'Q', 'BOSS', 'SOLDIER',
    'Q', 'J', 'J', 'A', 'J', 'ARCHITECT', 'A', 'WILD',
    'J', 'K', 'Q', 'J', 'AGENT', 'J', 'Q', 'Q',
    'ARCHITECT', 'HACKER', 'K', 'K', 'K', 'HACKER', 'WILD', 'A',
    'J', 'K', 'SOLDIER', 'A', 'K', 'Q', 'HACKER', 'A',
    'AGENT', 'WILD', 'BOSS', 'Q',
  ],
  // Reel 3 (67 symbols)
  [
    'A', 'Q', 'Q', 'A', 'BONUS', 'AGENT', 'Q', 'K',
    'J', 'J', 'K', 'Q', 'J', 'SOLDIER', 'J', 'J',
    'J', 'A', 'HACKER', 'K', 'WILD', 'Q', 'SOLDIER', 'Q',
    'K', 'AGENT', 'J', 'A', 'BOSS', 'J', 'K', 'Q',
    'Q', 'J', 'Q', 'Q', 'A', 'HACKER', 'J', 'A',
    'K', 'K', 'K', 'Q', 'K', 'K', 'WILD', 'A',
    'SOLDIER', 'WILD', 'ARCHITECT', 'HACKER', 'Q', 'K', 'K', 'BOSS',
    'BOSS', 'J', 'ARCHITECT', 'A', 'A', 'A', 'J', 'A',
    'J', 'BOSS', 'ARCHITECT',
  ],
  // Reel 4 (66 symbols)
  [
    'SOLDIER', 'Q', 'A', 'K', 'A', 'Q', 'K', 'A',
    'K', 'K', 'J', 'BOSS', 'J', 'Q', 'J', 'J',
    'J', 'J', 'J', 'Q', 'J', 'K', 'Q', 'HACKER',
    'A', 'Q', 'SOLDIER', 'A', 'J', 'BOSS', 'Q', 'BONUS',
    'A', 'A', 'BOSS', 'J', 'HACKER', 'A', 'K', 'Q',
    'AGENT', 'A', 'ARCHITECT', 'ARCHITECT', 'Q', 'J', 'J', 'K',
    'Q', 'A', 'ARCHITECT', 'J', 'A', 'K', 'K', 'J',
    'SOLDIER', 'HACKER', 'WILD', 'BOSS', 'Q', 'K', 'Q', 'K',
    'K', 'AGENT',
  ],
  // Reel 5 (65 symbols)
  [
    'BONUS', 'BOSS', 'K', 'ARCHITECT', 'K', 'ARCHITECT', 'J', 'K',
    'J', 'A', 'A', 'J', 'AGENT', 'SOLDIER', 'J', 'Q',
    'Q', 'J', 'K', 'ARCHITECT', 'Q', 'J', 'Q', 'J',
    'A', 'HACKER', 'Q', 'K', 'BOSS', 'AGENT', 'A', 'A',
    'A', 'Q', 'BOSS', 'HACKER', 'K', 'A', 'Q', 'Q',
    'K', 'J', 'K', 'J', 'A', 'Q', 'K', 'SOLDIER',
    'Q', 'K', 'A', 'J', 'A', 'SOLDIER', 'BOSS', 'J',
    'J', 'K', 'A', 'WILD', 'Q', 'HACKER', 'J', 'Q',
    'K',
  ],
];

// Base game, scatter-rich: drawn instead of the base reels now and then (config.RICH_REELS).
const baseRich = [
  // Reel 1 (70 symbols)
  [
    'HACKER', 'BONUS', 'J', 'A', 'J', 'AGENT', 'J', 'WILD',
    'J', 'Q', 'A', 'K', 'K', 'ARCHITECT', 'J', 'BONUS',
    'Q', 'Q', 'ARCHITECT', 'Q', 'SOLDIER', 'Q', 'ARCHITECT', 'SOLDIER',
    'SOLDIER', 'J', 'K', 'K', 'HACKER', 'BONUS', 'A', 'J',
    'K', 'J', 'A', 'Q', 'Q', 'Q', 'A', 'K',
    'K', 'Q', 'A', 'BONUS', 'Q', 'A', 'K', 'A',
    'Q', 'HACKER', 'Q', 'J', 'K', 'AGENT', 'A', 'J',
    'K', 'BONUS', 'BOSS', 'BOSS', 'J', 'K', 'A', 'A',
    'J', 'WILD', 'K', 'BOSS', 'J', 'BOSS',
  ],
  // Reel 2 (72 symbols)
  [
    'A', 'K', 'J', 'ARCHITECT', 'BONUS', 'A', 'WILD', 'J',
    'Q', 'K', 'SOLDIER', 'J', 'Q', 'K', 'Q', 'BOSS',
    'A', 'J', 'BONUS', 'J', 'A', 'A', 'WILD', 'SOLDIER',
    'J', 'AGENT', 'Q', 'BOSS', 'BOSS', 'J', 'J', 'K',
    'BONUS', 'Q', 'K', 'A', 'AGENT', 'Q', 'ARCHITECT', 'HACKER',
    'J', 'SOLDIER', 'A', 'Q', 'Q', 'ARCHITECT', 'BONUS', 'BOSS',
    'HACKER', 'HACKER', 'Q', 'Q', 'Q', 'Q', 'A', 'A',
    'J', 'K', 'K', 'J', 'BONUS', 'K', 'J', 'A',
    'K', 'A', 'J', 'K', 'WILD', 'K', 'J', 'K',
  ],
  // Reel 3 (71 symbols)
  [
    'K', 'J', 'HACKER', 'ARCHITECT', 'Q', 'BONUS', 'HACKER', 'K',
    'K', 'Q', 'J', 'Q', 'SOLDIER', 'Q', 'J', 'A',
    'WILD', 'J', 'A', 'BONUS', 'Q', 'K', 'AGENT', 'Q',
    'J', 'AGENT', 'A', 'WILD', 'K', 'Q', 'K', 'BOSS',
    'A', 'BONUS', 'A', 'A', 'K', 'A', 'Q', 'K',
    'A', 'BOSS', 'A', 'J', 'A', 'J', 'J', 'BONUS',
    'HACKER', 'K', 'J', 'J', 'K', 'BOSS', 'Q', 'J',
    'ARCHITECT', 'Q', 'ARCHITECT', 'K', 'Q', 'BONUS', 'Q', 'J',
    'SOLDIER', 'K', 'J', 'WILD', 'BOSS', 'SOLDIER', 'A',
  ],
  // Reel 4 (70 symbols)
  [
    'ARCHITECT', 'Q', 'J', 'Q', 'A', 'K', 'Q', 'J',
    'BONUS', 'A', 'J', 'A', 'J', 'J', 'Q', 'A',
    'K', 'SOLDIER', 'Q', 'HACKER', 'K', 'K', 'BONUS', 'HACKER',
    'SOLDIER', 'K', 'BOSS', 'A', 'Q', 'SOLDIER', 'Q', 'J',
    'Q', 'ARCHITECT', 'BOSS', 'WILD', 'BONUS', 'J', 'A', 'K',
    'ARCHITECT', 'Q', 'J', 'J', 'K', 'K', 'K', 'Q',
    'K', 'BOSS', 'BONUS', 'AGENT', 'J', 'A', 'Q', 'A',
    'A', 'J', 'K', 'K', 'A', 'J', 'Q', 'AGENT',
    'BONUS', 'A', 'BOSS', 'HACKER', 'J', 'J',
  ],
  // Reel 5 (69 symbols)
  [
    'BONUS', 'Q', 'Q', 'K', 'K', 'Q', 'Q', 'ARCHITECT',
    'K', 'A', 'HACKER', 'ARCHITECT', 'A', 'BONUS', 'J', 'K',
    'K', 'K', 'J', 'Q', 'J', 'K', 'A', 'J',
    'A', 'Q', 'BONUS', 'K', 'SOLDIER', 'Q', 'J', 'A',
    'BOSS', 'A', 'SOLDIER', 'Q', 'Q', 'J', 'J', 'BONUS',
    'K', 'J', 'AGENT', 'Q', 'A', 'A', 'A', 'K',
    'K', 'AGENT', 'J', 'HACKER', 'BONUS', 'Q', 'BOSS', 'A',
    'J', 'K', 'SOLDIER', 'ARCHITECT', 'Q', 'J', 'HACKER', 'BOSS',
    'J', 'A', 'WILD', 'J', 'BOSS',
  ],
];

// Free spins level 1. Scatters (BONUS) on every reel.
const fs1 = [
  // Reel 1 (51 symbols)
  [
    'K', 'SOLDIER', 'A', 'J', 'K', 'K', 'K', 'HACKER',
    'K', 'BONUS', 'A', 'K', 'A', 'K', 'K', 'A',
    'A', 'ARCHITECT', 'J', 'K', 'K', 'A', 'A', 'A',
    'J', 'A', 'BONUS', 'J', 'A', 'WILD', 'Q', 'K',
    'K', 'Q', 'K', 'K', 'A', 'A', 'K', 'AGENT',
    'K', 'BOSS', 'A', 'BONUS', 'A', 'A', 'WILD', 'K',
    'A', 'K', 'WILD',
  ],
  // Reel 2 (52 symbols)
  [
    'J', 'Q', 'K', 'A', 'K', 'K', 'K', 'BONUS',
    'WILD', 'K', 'J', 'WILD', 'A', 'A', 'AGENT', 'K',
    'K', 'Q', 'A', 'ARCHITECT', 'K', 'K', 'A', 'J',
    'BONUS', 'K', 'BOSS', 'A', 'K', 'A', 'A', 'K',
    'A', 'K', 'HACKER', 'K', 'J', 'A', 'K', 'A',
    'WILD', 'BONUS', 'K', 'K', 'WILD', 'A', 'A', 'A',
    'K', 'A', 'SOLDIER', 'A',
  ],
  // Reel 3 (52 symbols)
  [
    'ARCHITECT', 'A', 'K', 'A', 'A', 'A', 'K', 'A',
    'A', 'K', 'A', 'K', 'A', 'J', 'A', 'BONUS',
    'A', 'BOSS', 'K', 'A', 'WILD', 'K', 'K', 'Q',
    'A', 'J', 'K', 'K', 'K', 'A', 'A', 'WILD',
    'BONUS', 'K', 'K', 'K', 'WILD', 'SOLDIER', 'AGENT', 'A',
    'K', 'K', 'K', 'J', 'J', 'Q', 'A', 'K',
    'K', 'BONUS', 'WILD', 'HACKER',
  ],
  // Reel 4 (49 symbols)
  [
    'WILD', 'WILD', 'J', 'SOLDIER', 'BOSS', 'BONUS', 'K', 'SOLDIER',
    'K', 'K', 'A', 'A', 'A', 'K', 'A', 'WILD',
    'Q', 'A', 'K', 'A', 'A', 'BONUS', 'K', 'K',
    'ARCHITECT', 'K', 'A', 'K', 'K', 'K', 'Q', 'A',
    'K', 'A', 'BOSS', 'J', 'AGENT', 'BONUS', 'K', 'HACKER',
    'A', 'K', 'A', 'K', 'K', 'A', 'J', 'CASH',
    'A',
  ],
  // Reel 5 (49 symbols)
  [
    'K', 'J', 'Q', 'K', 'K', 'K', 'A', 'A',
    'K', 'A', 'J', 'A', 'BONUS', 'BOSS', 'A', 'K',
    'A', 'A', 'K', 'A', 'SOLDIER', 'WILD', 'K', 'A',
    'J', 'K', 'ARCHITECT', 'SOLDIER', 'BONUS', 'AGENT', 'K', 'K',
    'WILD', 'A', 'WILD', 'K', 'CASH', 'HACKER', 'K', 'A',
    'Q', 'K', 'K', 'A', 'BOSS', 'BONUS', 'A', 'A',
    'K',
  ],
];

// Free spins level 2. Scatters (BONUS) only on reels 1, 3 and 5.
const fs2 = [
  // Reel 1 (48 symbols)
  [
    'Q', 'K', 'BONUS', 'J', 'Q', 'K', 'CASH', 'K',
    'A', 'K', 'J', 'K', 'Q', 'Q', 'BOSS', 'J',
    'ARCHITECT', 'SOLDIER', 'BONUS', 'ARCHITECT', 'A', 'Q', 'CASH', 'J',
    'AGENT', 'A', 'A', 'BOSS', 'Q', 'J', 'J', 'J',
    'K', 'J', 'BONUS', 'J', 'A', 'Q', 'CASH', 'Q',
    'HACKER', 'Q', 'SOLDIER', 'K', 'J', 'J', 'Q', 'A',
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
  // Reel 3 (50 symbols)
  [
    'BONUS', 'BOSS', 'ARCHITECT', 'K', 'J', 'K', 'Q', 'AGENT',
    'WILD', 'Q', 'CASH', 'SOLDIER', 'Q', 'K', 'J', 'A',
    'BONUS', 'K', 'HACKER', 'WILD', 'Q', 'K', 'A', 'SOLDIER',
    'A', 'J', 'CASH', 'Q', 'Q', 'J', 'J', 'Q',
    'BONUS', 'A', 'J', 'J', 'ARCHITECT', 'Q', 'J', 'A',
    'K', 'J', 'CASH', 'K', 'Q', 'Q', 'J', 'A',
    'J', 'BOSS',
  ],
  // Reel 4 (49 symbols)
  [
    'A', 'K', 'ARCHITECT', 'SOLDIER', 'K', 'AGENT', 'HACKER', 'HACKER',
    'Q', 'Q', 'BOSS', 'A', 'CASH', 'J', 'ARCHITECT', 'HACKER',
    'Q', 'J', 'SOLDIER', 'K', 'J', 'SOLDIER', 'BOSS', 'BOSS',
    'A', 'K', 'Q', 'ARCHITECT', 'CASH', 'SOLDIER', 'K', 'AGENT',
    'SOLDIER', 'Q', 'A', 'K', 'AGENT', 'BOSS', 'A', 'A',
    'HACKER', 'ARCHITECT', 'J', 'WILD', 'CASH', 'BOSS', 'Q', 'J',
    'J',
  ],
  // Reel 5 (52 symbols)
  [
    'Q', 'BOSS', 'Q', 'ARCHITECT', 'CASH', 'K', 'K', 'HACKER',
    'K', 'Q', 'K', 'BONUS', 'A', 'J', 'SOLDIER', 'SOLDIER',
    'ARCHITECT', 'CASH', 'BOSS', 'BOSS', 'A', 'A', 'J', 'ARCHITECT',
    'SOLDIER', 'J', 'SOLDIER', 'K', 'BONUS', 'AGENT', 'CASH', 'Q',
    'AGENT', 'A', 'ARCHITECT', 'HACKER', 'A', 'SOLDIER', 'HACKER', 'J',
    'AGENT', 'J', 'A', 'CASH', 'Q', 'BOSS', 'BONUS', 'BOSS',
    'Q', 'HACKER', 'K', 'J',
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
  // Reel 3 (46 symbols)
  [
    'Q', 'K', 'ARCHITECT', 'A', 'Q', 'J', 'J', 'A',
    'A', 'ARCHITECT', 'Q', 'BOSS', 'BOSS', 'J', 'Q', 'Q',
    'A', 'J', 'SOLDIER', 'A', 'HACKER', 'K', 'BONUS', 'A',
    'SOLDIER', 'J', 'J', 'BOSS', 'A', 'BOSS', 'K', 'Q',
    'Q', 'SOLDIER', 'AGENT', 'SOLDIER', 'J', 'K', 'Q', 'J',
    'AGENT', 'HACKER', 'K', 'K', 'K', 'ARCHITECT',
  ],
  // Reel 4 (45 symbols)
  [
    'A', 'HACKER', 'J', 'HACKER', 'ARCHITECT', 'AGENT', 'HACKER', 'ARCHITECT',
    'Q', 'BOSS', 'Q', 'K', 'J', 'K', 'SOLDIER', 'ARCHITECT',
    'ARCHITECT', 'AGENT', 'HACKER', 'SOLDIER', 'A', 'Q', 'ARCHITECT', 'BOSS',
    'BOSS', 'BOSS', 'BOSS', 'SOLDIER', 'BOSS', 'SOLDIER', 'K', 'AGENT',
    'BOSS', 'AGENT', 'HACKER', 'A', 'SOLDIER', 'ARCHITECT', 'AGENT', 'A',
    'SOLDIER', 'J', 'Q', 'K', 'J',
  ],
  // Reel 5 (45 symbols)
  [
    'Q', 'K', 'J', 'Q', 'ARCHITECT', 'K', 'J', 'A',
    'Q', 'A', 'ARCHITECT', 'BOSS', 'SOLDIER', 'SOLDIER', 'K', 'SOLDIER',
    'A', 'AGENT', 'BOSS', 'A', 'Q', 'Q', 'J', 'A',
    'Q', 'A', 'J', 'BOSS', 'J', 'ARCHITECT', 'AGENT', 'Q',
    'A', 'K', 'HACKER', 'Q', 'BOSS', 'J', 'HACKER', 'SOLDIER',
    'J', 'J', 'K', 'K', 'K',
  ],
];

// Math version 2, free spins level 2 (sticky wilds). Scatters on reels 1, 3 and 5.
const fs2b = [
  // Reel 1 (48 symbols)
  [
    'ARCHITECT', 'K', 'BOSS', 'BOSS', 'AGENT', 'A', 'J', 'SOLDIER',
    'BONUS', 'J', 'K', 'BOSS', 'Q', 'A', 'Q', 'SOLDIER',
    'K', 'A', 'J', 'K', 'J', 'A', 'A', 'A',
    'BONUS', 'SOLDIER', 'SOLDIER', 'Q', 'Q', 'J', 'HACKER', 'K',
    'BOSS', 'J', 'Q', 'J', 'K', 'Q', 'ARCHITECT', 'HACKER',
    'BONUS', 'A', 'Q', 'AGENT', 'Q', 'ARCHITECT', 'K', 'J',
  ],
  // Reel 2 (45 symbols)
  [
    'J', 'BOSS', 'HACKER', 'BOSS', 'HACKER', 'SOLDIER', 'BOSS', 'Q',
    'BOSS', 'AGENT', 'J', 'ARCHITECT', 'A', 'HACKER', 'AGENT', 'A',
    'ARCHITECT', 'SOLDIER', 'ARCHITECT', 'K', 'K', 'ARCHITECT', 'BOSS', 'A',
    'K', 'HACKER', 'AGENT', 'J', 'Q', 'SOLDIER', 'AGENT', 'BOSS',
    'Q', 'AGENT', 'K', 'SOLDIER', 'A', 'Q', 'J', 'HACKER',
    'SOLDIER', 'ARCHITECT', 'BOSS', 'ARCHITECT', 'SOLDIER',
  ],
  // Reel 3 (48 symbols)
  [
    'A', 'Q', 'Q', 'ARCHITECT', 'A', 'J', 'A', 'K',
    'K', 'SOLDIER', 'J', 'A', 'BONUS', 'BOSS', 'BOSS', 'SOLDIER',
    'ARCHITECT', 'J', 'J', 'K', 'Q', 'AGENT', 'HACKER', 'Q',
    'J', 'ARCHITECT', 'Q', 'A', 'BONUS', 'K', 'AGENT', 'K',
    'A', 'SOLDIER', 'J', 'BOSS', 'K', 'BOSS', 'SOLDIER', 'J',
    'Q', 'Q', 'K', 'J', 'BONUS', 'HACKER', 'A', 'Q',
  ],
  // Reel 4 (45 symbols)
  [
    'BOSS', 'ARCHITECT', 'HACKER', 'A', 'Q', 'J', 'HACKER', 'BOSS',
    'AGENT', 'HACKER', 'SOLDIER', 'AGENT', 'ARCHITECT', 'Q', 'SOLDIER', 'A',
    'ARCHITECT', 'HACKER', 'K', 'K', 'Q', 'AGENT', 'A', 'ARCHITECT',
    'BOSS', 'ARCHITECT', 'A', 'SOLDIER', 'BOSS', 'SOLDIER', 'AGENT', 'J',
    'SOLDIER', 'HACKER', 'K', 'ARCHITECT', 'AGENT', 'K', 'BOSS', 'BOSS',
    'J', 'J', 'BOSS', 'SOLDIER', 'Q',
  ],
  // Reel 5 (48 symbols)
  [
    'J', 'A', 'Q', 'Q', 'AGENT', 'J', 'ARCHITECT', 'HACKER',
    'K', 'BONUS', 'J', 'J', 'K', 'A', 'K', 'ARCHITECT',
    'BOSS', 'BOSS', 'J', 'K', 'Q', 'SOLDIER', 'K', 'J',
    'ARCHITECT', 'BONUS', 'Q', 'A', 'A', 'Q', 'AGENT', 'A',
    'SOLDIER', 'A', 'K', 'K', 'SOLDIER', 'A', 'Q', 'J',
    'Q', 'BONUS', 'J', 'BOSS', 'Q', 'SOLDIER', 'HACKER', 'BOSS',
  ],
];

// Math version 2, free spins level 3 (persistent multiplier). Scatters only on reel 3.
const fs3b = [
  // Reel 1 (45 symbols)
  [
    'ARCHITECT', 'Q', 'CASH', 'Q', 'J', 'A', 'K', 'K',
    'BOSS', 'A', 'J', 'Q', 'Q', 'SOLDIER', 'Q', 'Q',
    'K', 'CASH', 'HACKER', 'A', 'J', 'Q', 'BOSS', 'A',
    'ARCHITECT', 'K', 'Q', 'J', 'Q', 'J', 'J', 'AGENT',
    'CASH', 'J', 'Q', 'A', 'J', 'K', 'K', 'J',
    'K', 'J', 'SOLDIER', 'J', 'A',
  ],
  // Reel 2 (45 symbols)
  [
    'Q', 'J', 'BOSS', 'ARCHITECT', 'Q', 'Q', 'J', 'CASH',
    'J', 'A', 'A', 'K', 'Q', 'J', 'J', 'J',
    'J', 'Q', 'K', 'A', 'K', 'ARCHITECT', 'CASH', 'HACKER',
    'Q', 'SOLDIER', 'A', 'J', 'J', 'Q', 'BOSS', 'Q',
    'A', 'K', 'AGENT', 'J', 'J', 'CASH', 'A', 'SOLDIER',
    'K', 'K', 'Q', 'Q', 'K',
  ],
  // Reel 3 (48 symbols)
  [
    'J', 'K', 'SOLDIER', 'J', 'K', 'J', 'A', 'WILD',
    'K', 'Q', 'ARCHITECT', 'CASH', 'A', 'Q', 'K', 'Q',
    'A', 'Q', 'A', 'K', 'J', 'Q', 'J', 'ARCHITECT',
    'J', 'J', 'BOSS', 'CASH', 'J', 'Q', 'WILD', 'Q',
    'Q', 'J', 'SOLDIER', 'AGENT', 'BOSS', 'J', 'A', 'K',
    'BONUS', 'K', 'HACKER', 'CASH', 'Q', 'J', 'Q', 'A',
  ],
  // Reel 4 (48 symbols)
  [
    'K', 'SOLDIER', 'J', 'ARCHITECT', 'A', 'BOSS', 'ARCHITECT', 'A',
    'A', 'AGENT', 'SOLDIER', 'K', 'J', 'ARCHITECT', 'BOSS', 'AGENT',
    'K', 'Q', 'Q', 'CASH', 'A', 'K', 'AGENT', 'Q',
    'BOSS', 'SOLDIER', 'J', 'ARCHITECT', 'Q', 'BOSS', 'HACKER', 'J',
    'J', 'WILD', 'Q', 'J', 'HACKER', 'HACKER', 'HACKER', 'SOLDIER',
    'K', 'K', 'Q', 'CASH', 'A', 'BOSS', 'A', 'SOLDIER',
  ],
  // Reel 5 (47 symbols)
  [
    'BOSS', 'A', 'SOLDIER', 'ARCHITECT', 'SOLDIER', 'Q', 'SOLDIER', 'AGENT',
    'Q', 'HACKER', 'BOSS', 'A', 'ARCHITECT', 'A', 'Q', 'K',
    'J', 'CASH', 'Q', 'A', 'AGENT', 'HACKER', 'Q', 'J',
    'ARCHITECT', 'J', 'J', 'J', 'SOLDIER', 'HACKER', 'A', 'K',
    'A', 'SOLDIER', 'BOSS', 'BOSS', 'K', 'ARCHITECT', 'Q', 'K',
    'CASH', 'AGENT', 'BOSS', 'K', 'K', 'HACKER', 'J',
  ],
];

// Gem versions (3 and 4), base game: as the base reels, with silver as the scatter.
const baseG = [
  // Reel 1 (66 symbols)
  [
    'A', 'HACKER', 'Q', 'SOLDIER', 'J', 'J', 'K', 'A',
    'Q', 'AGENT', 'Q', 'ARCHITECT', 'A', 'A', 'Q', 'BOSS',
    'Q', 'K', 'HACKER', 'K', 'A', 'WILD', 'ARCHITECT', 'Q',
    'J', 'SILVER', 'J', 'BOSS', 'Q', 'J', 'J', 'Q',
    'K', 'Q', 'K', 'Q', 'HACKER', 'K', 'K', 'A',
    'ARCHITECT', 'J', 'J', 'K', 'A', 'BOSS', 'A', 'WILD',
    'Q', 'J', 'J', 'K', 'K', 'A', 'J', 'K',
    'A', 'AGENT', 'J', 'Q', 'K', 'J', 'SOLDIER', 'A',
    'SOLDIER', 'BOSS',
  ],
  // Reel 2 (68 symbols)
  [
    'J', 'Q', 'Q', 'A', 'A', 'K', 'K', 'J',
    'Q', 'J', 'K', 'K', 'Q', 'A', 'SOLDIER', 'BOSS',
    'ARCHITECT', 'J', 'J', 'J', 'SILVER', 'J', 'A', 'A',
    'K', 'Q', 'A', 'K', 'BOSS', 'Q', 'BOSS', 'SOLDIER',
    'Q', 'J', 'J', 'A', 'J', 'ARCHITECT', 'A', 'WILD',
    'J', 'K', 'Q', 'J', 'AGENT', 'J', 'Q', 'Q',
    'ARCHITECT', 'HACKER', 'K', 'K', 'K', 'HACKER', 'WILD', 'A',
    'J', 'K', 'SOLDIER', 'A', 'K', 'Q', 'HACKER', 'A',
    'AGENT', 'WILD', 'BOSS', 'Q',
  ],
  // Reel 3 (67 symbols)
  [
    'A', 'Q', 'Q', 'A', 'SILVER', 'AGENT', 'Q', 'K',
    'J', 'J', 'K', 'Q', 'J', 'SOLDIER', 'J', 'J',
    'J', 'A', 'HACKER', 'K', 'WILD', 'Q', 'SOLDIER', 'Q',
    'K', 'AGENT', 'J', 'A', 'BOSS', 'J', 'K', 'Q',
    'Q', 'J', 'Q', 'Q', 'A', 'HACKER', 'J', 'A',
    'K', 'K', 'K', 'Q', 'K', 'K', 'WILD', 'A',
    'SOLDIER', 'WILD', 'ARCHITECT', 'HACKER', 'Q', 'K', 'K', 'BOSS',
    'BOSS', 'J', 'ARCHITECT', 'A', 'A', 'A', 'J', 'A',
    'J', 'BOSS', 'ARCHITECT',
  ],
  // Reel 4 (66 symbols)
  [
    'SOLDIER', 'Q', 'A', 'K', 'A', 'Q', 'K', 'A',
    'K', 'K', 'J', 'BOSS', 'J', 'Q', 'J', 'J',
    'J', 'J', 'J', 'Q', 'J', 'K', 'Q', 'HACKER',
    'A', 'Q', 'SOLDIER', 'A', 'J', 'BOSS', 'Q', 'SILVER',
    'A', 'A', 'BOSS', 'J', 'HACKER', 'A', 'K', 'Q',
    'AGENT', 'A', 'ARCHITECT', 'ARCHITECT', 'Q', 'J', 'J', 'K',
    'Q', 'A', 'ARCHITECT', 'J', 'A', 'K', 'K', 'J',
    'SOLDIER', 'HACKER', 'WILD', 'BOSS', 'Q', 'K', 'Q', 'K',
    'K', 'AGENT',
  ],
  // Reel 5 (65 symbols)
  [
    'SILVER', 'BOSS', 'K', 'ARCHITECT', 'K', 'ARCHITECT', 'J', 'K',
    'J', 'A', 'A', 'J', 'AGENT', 'SOLDIER', 'J', 'Q',
    'Q', 'J', 'K', 'ARCHITECT', 'Q', 'J', 'Q', 'J',
    'A', 'HACKER', 'Q', 'K', 'BOSS', 'AGENT', 'A', 'A',
    'A', 'Q', 'BOSS', 'HACKER', 'K', 'A', 'Q', 'Q',
    'K', 'J', 'K', 'J', 'A', 'Q', 'K', 'SOLDIER',
    'Q', 'K', 'A', 'J', 'A', 'SOLDIER', 'BOSS', 'J',
    'J', 'K', 'A', 'WILD', 'Q', 'HACKER', 'J', 'Q',
    'K',
  ],
];

// Gem versions, base game, scatter-rich, with silver as the scatter.
const baseRichG = [
  // Reel 1 (70 symbols)
  [
    'HACKER', 'J', 'A', 'J', 'AGENT', 'J', 'WILD', 'SILVER',
    'J', 'Q', 'A', 'K', 'K', 'ARCHITECT', 'J', 'Q',
    'Q', 'ARCHITECT', 'Q', 'SOLDIER', 'Q', 'SILVER', 'ARCHITECT', 'SOLDIER',
    'SOLDIER', 'J', 'K', 'K', 'HACKER', 'A', 'J', 'K',
    'J', 'A', 'Q', 'SILVER', 'Q', 'Q', 'A', 'K',
    'K', 'Q', 'A', 'Q', 'A', 'K', 'A', 'Q',
    'HACKER', 'SILVER', 'Q', 'J', 'K', 'AGENT', 'A', 'J',
    'K', 'BOSS', 'BOSS', 'J', 'K', 'A', 'A', 'SILVER',
    'J', 'WILD', 'K', 'BOSS', 'J', 'BOSS',
  ],
  // Reel 2 (72 symbols)
  [
    'A', 'K', 'J', 'ARCHITECT', 'SILVER', 'A', 'WILD', 'J',
    'Q', 'K', 'SOLDIER', 'J', 'Q', 'K', 'Q', 'BOSS',
    'A', 'J', 'SILVER', 'J', 'A', 'A', 'WILD', 'SOLDIER',
    'J', 'AGENT', 'Q', 'BOSS', 'BOSS', 'J', 'J', 'K',
    'SILVER', 'Q', 'K', 'A', 'AGENT', 'Q', 'ARCHITECT', 'HACKER',
    'J', 'SOLDIER', 'A', 'Q', 'Q', 'ARCHITECT', 'SILVER', 'BOSS',
    'HACKER', 'HACKER', 'Q', 'Q', 'Q', 'Q', 'A', 'A',
    'J', 'K', 'K', 'J', 'SILVER', 'K', 'J', 'A',
    'K', 'A', 'J', 'K', 'WILD', 'K', 'J', 'K',
  ],
  // Reel 3 (71 symbols)
  [
    'K', 'J', 'HACKER', 'ARCHITECT', 'Q', 'SILVER', 'HACKER', 'K',
    'K', 'Q', 'J', 'Q', 'SOLDIER', 'Q', 'J', 'A',
    'WILD', 'J', 'A', 'SILVER', 'Q', 'K', 'AGENT', 'Q',
    'J', 'AGENT', 'A', 'WILD', 'K', 'Q', 'K', 'BOSS',
    'A', 'SILVER', 'A', 'A', 'K', 'A', 'Q', 'K',
    'A', 'BOSS', 'A', 'J', 'A', 'J', 'J', 'SILVER',
    'HACKER', 'K', 'J', 'J', 'K', 'BOSS', 'Q', 'J',
    'ARCHITECT', 'Q', 'ARCHITECT', 'K', 'Q', 'SILVER', 'Q', 'J',
    'SOLDIER', 'K', 'J', 'WILD', 'BOSS', 'SOLDIER', 'A',
  ],
  // Reel 4 (70 symbols)
  [
    'ARCHITECT', 'SILVER', 'Q', 'J', 'Q', 'A', 'K', 'Q',
    'J', 'A', 'J', 'A', 'J', 'J', 'Q', 'SILVER',
    'A', 'K', 'SOLDIER', 'Q', 'HACKER', 'K', 'K', 'HACKER',
    'SOLDIER', 'K', 'BOSS', 'A', 'Q', 'SILVER', 'SOLDIER', 'Q',
    'J', 'Q', 'ARCHITECT', 'BOSS', 'WILD', 'J', 'A', 'K',
    'ARCHITECT', 'Q', 'J', 'SILVER', 'J', 'K', 'K', 'K',
    'Q', 'K', 'BOSS', 'AGENT', 'J', 'A', 'Q', 'A',
    'A', 'SILVER', 'J', 'K', 'K', 'A', 'J', 'Q',
    'AGENT', 'A', 'BOSS', 'HACKER', 'J', 'J',
  ],
  // Reel 5 (69 symbols)
  [
    'Q', 'Q', 'K', 'K', 'Q', 'Q', 'ARCHITECT', 'K',
    'A', 'HACKER', 'SILVER', 'ARCHITECT', 'A', 'J', 'K', 'K',
    'K', 'J', 'Q', 'J', 'K', 'A', 'J', 'SILVER',
    'A', 'Q', 'K', 'SOLDIER', 'Q', 'J', 'A', 'BOSS',
    'A', 'SOLDIER', 'Q', 'Q', 'SILVER', 'J', 'J', 'K',
    'J', 'AGENT', 'Q', 'A', 'A', 'A', 'K', 'K',
    'AGENT', 'SILVER', 'J', 'HACKER', 'Q', 'BOSS', 'A', 'J',
    'K', 'SOLDIER', 'ARCHITECT', 'Q', 'J', 'HACKER', 'SILVER', 'BOSS',
    'J', 'A', 'WILD', 'J', 'BOSS',
  ],
];

// Gem versions, level 1: gold and diamond on reel 5.
const fs1g = [
  // Reel 1 (48 symbols)
  [
    'K', 'SOLDIER', 'A', 'J', 'K', 'K', 'K', 'HACKER',
    'K', 'A', 'K', 'A', 'K', 'K', 'A', 'A',
    'ARCHITECT', 'J', 'K', 'K', 'A', 'A', 'A', 'J',
    'A', 'J', 'A', 'WILD', 'Q', 'K', 'K', 'Q',
    'K', 'K', 'A', 'A', 'K', 'AGENT', 'K', 'BOSS',
    'A', 'A', 'A', 'WILD', 'K', 'A', 'K', 'WILD',
  ],
  // Reel 2 (49 symbols)
  [
    'J', 'Q', 'K', 'A', 'K', 'K', 'K', 'WILD',
    'K', 'J', 'WILD', 'A', 'A', 'AGENT', 'K', 'K',
    'Q', 'A', 'ARCHITECT', 'K', 'K', 'A', 'J', 'K',
    'BOSS', 'A', 'K', 'A', 'A', 'K', 'A', 'K',
    'HACKER', 'K', 'J', 'A', 'K', 'A', 'WILD', 'K',
    'K', 'WILD', 'A', 'A', 'A', 'K', 'A', 'SOLDIER',
    'A',
  ],
  // Reel 3 (49 symbols)
  [
    'ARCHITECT', 'A', 'K', 'A', 'A', 'A', 'K', 'A',
    'A', 'K', 'A', 'K', 'A', 'J', 'A', 'A',
    'BOSS', 'K', 'A', 'WILD', 'K', 'K', 'Q', 'A',
    'J', 'K', 'K', 'K', 'A', 'A', 'WILD', 'K',
    'K', 'K', 'WILD', 'SOLDIER', 'AGENT', 'A', 'K', 'K',
    'K', 'J', 'J', 'Q', 'A', 'K', 'K', 'WILD',
    'HACKER',
  ],
  // Reel 4 (46 symbols)
  [
    'WILD', 'WILD', 'J', 'SOLDIER', 'BOSS', 'K', 'SOLDIER', 'K',
    'K', 'A', 'A', 'A', 'K', 'A', 'WILD', 'CASH',
    'Q', 'A', 'K', 'A', 'A', 'K', 'K', 'ARCHITECT',
    'K', 'A', 'K', 'K', 'K', 'Q', 'A', 'K',
    'A', 'BOSS', 'J', 'AGENT', 'K', 'HACKER', 'A', 'K',
    'A', 'K', 'K', 'A', 'J', 'A',
  ],
  // Reel 5 (48 symbols)
  [
    'GOLD', 'K', 'J', 'Q', 'K', 'K', 'K', 'A',
    'A', 'K', 'A', 'J', 'A', 'BOSS', 'A', 'K',
    'A', 'A', 'K', 'A', 'SOLDIER', 'WILD', 'K', 'A',
    'DIAMOND', 'J', 'K', 'ARCHITECT', 'SOLDIER', 'AGENT', 'K', 'K',
    'WILD', 'A', 'WILD', 'K', 'HACKER', 'K', 'A', 'CASH',
    'Q', 'K', 'K', 'A', 'BOSS', 'A', 'A', 'K',
  ],
];

// Math version 3, level 2 (persistent multiplier): gold, diamond and emerald on reel 5.
const fs2g = [
  // Reel 1 (45 symbols)
  [
    'Q', 'K', 'CASH', 'J', 'Q', 'K', 'K', 'A',
    'K', 'J', 'K', 'Q', 'Q', 'BOSS', 'J', 'ARCHITECT',
    'SOLDIER', 'CASH', 'ARCHITECT', 'A', 'Q', 'J', 'AGENT', 'A',
    'A', 'BOSS', 'Q', 'J', 'J', 'J', 'K', 'J',
    'CASH', 'J', 'A', 'Q', 'Q', 'HACKER', 'Q', 'SOLDIER',
    'K', 'J', 'J', 'Q', 'A',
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
  // Reel 3 (47 symbols)
  [
    'CASH', 'BOSS', 'ARCHITECT', 'K', 'J', 'K', 'Q', 'AGENT',
    'WILD', 'Q', 'SOLDIER', 'Q', 'K', 'J', 'A', 'CASH',
    'K', 'HACKER', 'WILD', 'Q', 'K', 'A', 'SOLDIER', 'A',
    'J', 'Q', 'Q', 'J', 'J', 'Q', 'CASH', 'A',
    'J', 'J', 'ARCHITECT', 'Q', 'J', 'A', 'K', 'J',
    'K', 'Q', 'Q', 'J', 'A', 'J', 'BOSS',
  ],
  // Reel 4 (49 symbols)
  [
    'A', 'K', 'ARCHITECT', 'SOLDIER', 'K', 'AGENT', 'HACKER', 'HACKER',
    'Q', 'Q', 'BOSS', 'A', 'CASH', 'J', 'ARCHITECT', 'HACKER',
    'Q', 'J', 'SOLDIER', 'K', 'J', 'SOLDIER', 'BOSS', 'BOSS',
    'A', 'K', 'Q', 'ARCHITECT', 'CASH', 'SOLDIER', 'K', 'AGENT',
    'SOLDIER', 'Q', 'A', 'K', 'AGENT', 'BOSS', 'A', 'A',
    'HACKER', 'ARCHITECT', 'J', 'WILD', 'CASH', 'BOSS', 'Q', 'J',
    'J',
  ],
  // Reel 5 (52 symbols)
  [
    'Q', 'BOSS', 'Q', 'ARCHITECT', 'K', 'K', 'HACKER', 'CASH',
    'EMERALD', 'K', 'Q', 'K', 'A', 'J', 'SOLDIER', 'SOLDIER',
    'ARCHITECT', 'BOSS', 'BOSS', 'A', 'CASH', 'A', 'J', 'ARCHITECT',
    'SOLDIER', 'GOLD', 'J', 'SOLDIER', 'K', 'AGENT', 'Q', 'AGENT',
    'A', 'CASH', 'ARCHITECT', 'HACKER', 'A', 'SOLDIER', 'HACKER', 'J',
    'AGENT', 'J', 'DIAMOND', 'A', 'Q', 'BOSS', 'CASH', 'BOSS',
    'Q', 'HACKER', 'K', 'J',
  ],
];

// Math version 3, level 3 (sticky wilds): gold, diamond and emerald on reel 5.
const fs3g = [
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
  // Reel 3 (45 symbols)
  [
    'Q', 'K', 'ARCHITECT', 'A', 'Q', 'J', 'J', 'A',
    'A', 'ARCHITECT', 'Q', 'BOSS', 'BOSS', 'J', 'Q', 'Q',
    'A', 'J', 'SOLDIER', 'A', 'HACKER', 'K', 'A', 'SOLDIER',
    'J', 'J', 'BOSS', 'A', 'BOSS', 'K', 'Q', 'Q',
    'SOLDIER', 'AGENT', 'SOLDIER', 'J', 'K', 'Q', 'J', 'AGENT',
    'HACKER', 'K', 'K', 'K', 'ARCHITECT',
  ],
  // Reel 4 (45 symbols)
  [
    'A', 'HACKER', 'J', 'HACKER', 'ARCHITECT', 'AGENT', 'HACKER', 'ARCHITECT',
    'Q', 'BOSS', 'Q', 'K', 'J', 'K', 'SOLDIER', 'ARCHITECT',
    'ARCHITECT', 'AGENT', 'HACKER', 'SOLDIER', 'A', 'Q', 'ARCHITECT', 'BOSS',
    'BOSS', 'BOSS', 'BOSS', 'SOLDIER', 'BOSS', 'SOLDIER', 'K', 'AGENT',
    'BOSS', 'AGENT', 'HACKER', 'A', 'SOLDIER', 'ARCHITECT', 'AGENT', 'A',
    'SOLDIER', 'J', 'Q', 'K', 'J',
  ],
  // Reel 5 (48 symbols)
  [
    'Q', 'K', 'J', 'Q', 'ARCHITECT', 'K', 'J', 'A',
    'EMERALD', 'Q', 'A', 'ARCHITECT', 'BOSS', 'SOLDIER', 'SOLDIER', 'K',
    'SOLDIER', 'A', 'AGENT', 'BOSS', 'A', 'Q', 'Q', 'J',
    'GOLD', 'A', 'Q', 'A', 'J', 'BOSS', 'J', 'ARCHITECT',
    'AGENT', 'Q', 'A', 'K', 'HACKER', 'Q', 'BOSS', 'J',
    'DIAMOND', 'HACKER', 'SOLDIER', 'J', 'J', 'K', 'K', 'K',
  ],
];

// Math version 4, level 2 (sticky wilds): gold, diamond and emerald on reel 5.
const fs2gb = [
  // Reel 1 (45 symbols)
  [
    'ARCHITECT', 'K', 'BOSS', 'BOSS', 'AGENT', 'A', 'J', 'SOLDIER',
    'J', 'K', 'BOSS', 'Q', 'A', 'Q', 'SOLDIER', 'K',
    'A', 'J', 'K', 'J', 'A', 'A', 'A', 'SOLDIER',
    'SOLDIER', 'Q', 'Q', 'J', 'HACKER', 'K', 'BOSS', 'J',
    'Q', 'J', 'K', 'Q', 'ARCHITECT', 'HACKER', 'A', 'Q',
    'AGENT', 'Q', 'ARCHITECT', 'K', 'J',
  ],
  // Reel 2 (45 symbols)
  [
    'J', 'BOSS', 'HACKER', 'BOSS', 'HACKER', 'SOLDIER', 'BOSS', 'Q',
    'BOSS', 'AGENT', 'J', 'ARCHITECT', 'A', 'HACKER', 'AGENT', 'A',
    'ARCHITECT', 'SOLDIER', 'ARCHITECT', 'K', 'K', 'ARCHITECT', 'BOSS', 'A',
    'K', 'HACKER', 'AGENT', 'J', 'Q', 'SOLDIER', 'AGENT', 'BOSS',
    'Q', 'AGENT', 'K', 'SOLDIER', 'A', 'Q', 'J', 'HACKER',
    'SOLDIER', 'ARCHITECT', 'BOSS', 'ARCHITECT', 'SOLDIER',
  ],
  // Reel 3 (45 symbols)
  [
    'A', 'Q', 'Q', 'ARCHITECT', 'A', 'J', 'A', 'K',
    'K', 'SOLDIER', 'J', 'A', 'BOSS', 'BOSS', 'SOLDIER', 'ARCHITECT',
    'J', 'J', 'K', 'Q', 'AGENT', 'HACKER', 'Q', 'J',
    'ARCHITECT', 'Q', 'A', 'K', 'AGENT', 'K', 'A', 'SOLDIER',
    'J', 'BOSS', 'K', 'BOSS', 'SOLDIER', 'J', 'Q', 'Q',
    'K', 'J', 'HACKER', 'A', 'Q',
  ],
  // Reel 4 (45 symbols)
  [
    'BOSS', 'ARCHITECT', 'HACKER', 'A', 'Q', 'J', 'HACKER', 'BOSS',
    'AGENT', 'HACKER', 'SOLDIER', 'AGENT', 'ARCHITECT', 'Q', 'SOLDIER', 'A',
    'ARCHITECT', 'HACKER', 'K', 'K', 'Q', 'AGENT', 'A', 'ARCHITECT',
    'BOSS', 'ARCHITECT', 'A', 'SOLDIER', 'BOSS', 'SOLDIER', 'AGENT', 'J',
    'SOLDIER', 'HACKER', 'K', 'ARCHITECT', 'AGENT', 'K', 'BOSS', 'BOSS',
    'J', 'J', 'BOSS', 'SOLDIER', 'Q',
  ],
  // Reel 5 (48 symbols)
  [
    'J', 'A', 'Q', 'Q', 'AGENT', 'J', 'ARCHITECT', 'HACKER',
    'K', 'J', 'J', 'K', 'A', 'GOLD', 'K', 'ARCHITECT',
    'BOSS', 'BOSS', 'J', 'K', 'Q', 'SOLDIER', 'K', 'J',
    'ARCHITECT', 'Q', 'A', 'A', 'Q', 'EMERALD', 'AGENT', 'A',
    'SOLDIER', 'A', 'K', 'K', 'SOLDIER', 'A', 'Q', 'J',
    'Q', 'J', 'BOSS', 'Q', 'SOLDIER', 'DIAMOND', 'HACKER', 'BOSS',
  ],
];

// Math version 4, level 3 (persistent multiplier): gold, diamond and emerald on reel 5.
const fs3gb = [
  // Reel 1 (45 symbols)
  [
    'ARCHITECT', 'Q', 'CASH', 'Q', 'J', 'A', 'K', 'K',
    'BOSS', 'A', 'J', 'Q', 'Q', 'SOLDIER', 'Q', 'Q',
    'K', 'CASH', 'HACKER', 'A', 'J', 'Q', 'BOSS', 'A',
    'ARCHITECT', 'K', 'Q', 'J', 'Q', 'J', 'J', 'AGENT',
    'CASH', 'J', 'Q', 'A', 'J', 'K', 'K', 'J',
    'K', 'J', 'SOLDIER', 'J', 'A',
  ],
  // Reel 2 (45 symbols)
  [
    'Q', 'J', 'BOSS', 'ARCHITECT', 'Q', 'Q', 'J', 'CASH',
    'J', 'A', 'A', 'K', 'Q', 'J', 'J', 'J',
    'J', 'Q', 'K', 'A', 'K', 'ARCHITECT', 'CASH', 'HACKER',
    'Q', 'SOLDIER', 'A', 'J', 'J', 'Q', 'BOSS', 'Q',
    'A', 'K', 'AGENT', 'J', 'J', 'CASH', 'A', 'SOLDIER',
    'K', 'K', 'Q', 'Q', 'K',
  ],
  // Reel 3 (47 symbols)
  [
    'J', 'K', 'SOLDIER', 'J', 'K', 'J', 'A', 'WILD',
    'K', 'Q', 'ARCHITECT', 'A', 'CASH', 'Q', 'K', 'Q',
    'A', 'Q', 'A', 'K', 'J', 'Q', 'J', 'ARCHITECT',
    'J', 'J', 'BOSS', 'CASH', 'J', 'Q', 'WILD', 'Q',
    'Q', 'J', 'SOLDIER', 'AGENT', 'BOSS', 'J', 'A', 'K',
    'K', 'HACKER', 'CASH', 'Q', 'J', 'Q', 'A',
  ],
  // Reel 4 (48 symbols)
  [
    'K', 'SOLDIER', 'J', 'ARCHITECT', 'A', 'BOSS', 'ARCHITECT', 'A',
    'A', 'AGENT', 'SOLDIER', 'K', 'J', 'ARCHITECT', 'BOSS', 'AGENT',
    'K', 'Q', 'Q', 'CASH', 'A', 'K', 'AGENT', 'Q',
    'BOSS', 'SOLDIER', 'J', 'ARCHITECT', 'Q', 'BOSS', 'HACKER', 'J',
    'J', 'WILD', 'Q', 'J', 'HACKER', 'HACKER', 'HACKER', 'SOLDIER',
    'K', 'K', 'Q', 'CASH', 'A', 'BOSS', 'A', 'SOLDIER',
  ],
  // Reel 5 (50 symbols)
  [
    'BOSS', 'A', 'SOLDIER', 'ARCHITECT', 'SOLDIER', 'Q', 'SOLDIER', 'AGENT',
    'Q', 'HACKER', 'BOSS', 'A', 'EMERALD', 'ARCHITECT', 'A', 'Q',
    'K', 'J', 'CASH', 'Q', 'A', 'AGENT', 'HACKER', 'Q',
    'J', 'ARCHITECT', 'J', 'J', 'GOLD', 'J', 'SOLDIER', 'HACKER',
    'A', 'K', 'A', 'SOLDIER', 'BOSS', 'BOSS', 'K', 'ARCHITECT',
    'Q', 'K', 'CASH', 'AGENT', 'DIAMOND', 'BOSS', 'K', 'K',
    'HACKER', 'J',
  ],
];

// Math version 5 (freeze gems), level 1: wilds and multipliers on every reel; gold and diamond on reel 5.
const fs1h = [
  // Reel 1 (48 symbols)
  [
    'Q', 'K', 'J', 'CASH', 'J', 'J', 'K', 'SOLDIER',
    'J', 'AGENT', 'Q', 'Q', 'CASH', 'Q', 'A', 'J',
    'K', 'Q', 'Q', 'A', 'J', 'CASH', 'Q', 'J',
    'BOSS', 'J', 'ARCHITECT', 'BOSS', 'Q', 'HACKER', 'CASH', 'K',
    'A', 'J', 'A', 'A', 'J', 'K', 'SOLDIER', 'CASH',
    'K', 'ARCHITECT', 'A', 'J', 'Q', 'Q', 'WILD', 'K',
  ],
  // Reel 2 (49 symbols)
  [
    'CASH', 'Q', 'ARCHITECT', 'BOSS', 'J', 'ARCHITECT', 'HACKER', 'K',
    'A', 'CASH', 'Q', 'K', 'J', 'J', 'Q', 'A',
    'SOLDIER', 'K', 'CASH', 'Q', 'A', 'A', 'AGENT', 'A',
    'Q', 'WILD', 'J', 'CASH', 'K', 'J', 'BOSS', 'A',
    'J', 'Q', 'J', 'Q', 'CASH', 'SOLDIER', 'J', 'Q',
    'WILD', 'K', 'J', 'J', 'K', 'Q', 'K', 'Q',
    'J',
  ],
  // Reel 3 (49 symbols)
  [
    'Q', 'Q', 'CASH', 'J', 'K', 'BOSS', 'K', 'A',
    'J', 'K', 'Q', 'CASH', 'Q', 'Q', 'SOLDIER', 'AGENT',
    'A', 'J', 'K', 'A', 'CASH', 'J', 'K', 'J',
    'J', 'WILD', 'J', 'SOLDIER', 'J', 'CASH', 'K', 'A',
    'ARCHITECT', 'J', 'Q', 'HACKER', 'K', 'J', 'CASH', 'Q',
    'Q', 'Q', 'WILD', 'A', 'ARCHITECT', 'J', 'Q', 'BOSS',
    'A',
  ],
  // Reel 4 (52 symbols)
  [
    'BOSS', 'K', 'WILD', 'CASH', 'BOSS', 'BOSS', 'K', 'J',
    'A', 'K', 'Q', 'J', 'BOSS', 'CASH', 'WILD', 'K',
    'SOLDIER', 'SOLDIER', 'Q', 'A', 'HACKER', 'HACKER', 'Q', 'CASH',
    'ARCHITECT', 'Q', 'HACKER', 'Q', 'J', 'ARCHITECT', 'BOSS', 'HACKER',
    'SOLDIER', 'CASH', 'J', 'ARCHITECT', 'SOLDIER', 'A', 'AGENT', 'SOLDIER',
    'A', 'K', 'AGENT', 'CASH', 'J', 'A', 'K', 'A',
    'ARCHITECT', 'J', 'AGENT', 'Q',
  ],
  // Reel 5 (61 symbols)
  [
    'A', 'BOSS', 'ARCHITECT', 'BOSS', 'AGENT', 'CASH', 'J', 'SOLDIER',
    'K', 'A', 'K', 'J', 'SOLDIER', 'J', 'Q', 'WILD',
    'CASH', 'K', 'DIAMOND', 'J', 'SOLDIER', 'J', 'J', 'A',
    'HACKER', 'AGENT', 'J', 'J', 'CASH', 'WILD', 'SOLDIER', 'HACKER',
    'AGENT', 'J', 'Q', 'BOSS', 'K', 'Q', 'DIAMOND', 'ARCHITECT',
    'CASH', 'SOLDIER', 'Q', 'K', 'ARCHITECT', 'A', 'ARCHITECT', 'BOSS',
    'J', 'HACKER', 'HACKER', 'CASH', 'J', 'Q', 'K', 'BOSS',
    'Q', 'J', 'GOLD', 'A', 'A',
  ],
];

// Math version 5, level 2: wilds and multipliers on every reel; gold, diamond and emerald on reel 5.
const fs2h = [
  // Reel 1 (49 symbols)
  [
    'A', 'J', 'J', 'Q', 'Q', 'A', 'AGENT', 'J',
    'ARCHITECT', 'K', 'Q', 'CASH', 'WILD', 'K', 'Q', 'Q',
    'J', 'K', 'Q', 'BOSS', 'J', 'ARCHITECT', 'WILD', 'K',
    'WILD', 'A', 'K', 'A', 'Q', 'A', 'K', 'HACKER',
    'J', 'J', 'WILD', 'CASH', 'J', 'Q', 'Q', 'BOSS',
    'WILD', 'SOLDIER', 'Q', 'K', 'J', 'J', 'J', 'A',
    'SOLDIER',
  ],
  // Reel 2 (49 symbols)
  [
    'AGENT', 'WILD', 'K', 'K', 'Q', 'ARCHITECT', 'K', 'A',
    'CASH', 'SOLDIER', 'K', 'J', 'J', 'A', 'Q', 'Q',
    'SOLDIER', 'BOSS', 'WILD', 'J', 'J', 'A', 'J', 'Q',
    'A', 'K', 'A', 'J', 'WILD', 'J', 'J', 'Q',
    'CASH', 'Q', 'K', 'J', 'WILD', 'HACKER', 'K', 'J',
    'J', 'ARCHITECT', 'Q', 'Q', 'Q', 'Q', 'A', 'BOSS',
    'WILD',
  ],
  // Reel 3 (49 symbols)
  [
    'WILD', 'A', 'K', 'Q', 'Q', 'J', 'J', 'ARCHITECT',
    'WILD', 'J', 'CASH', 'K', 'WILD', 'ARCHITECT', 'J', 'WILD',
    'AGENT', 'Q', 'BOSS', 'SOLDIER', 'SOLDIER', 'HACKER', 'A', 'A',
    'A', 'BOSS', 'K', 'Q', 'J', 'J', 'Q', 'J',
    'Q', 'WILD', 'CASH', 'J', 'K', 'A', 'K', 'J',
    'Q', 'A', 'Q', 'Q', 'Q', 'J', 'J', 'K',
    'K',
  ],
  // Reel 4 (52 symbols)
  [
    'K', 'J', 'ARCHITECT', 'SOLDIER', 'CASH', 'Q', 'SOLDIER', 'HACKER',
    'HACKER', 'A', 'HACKER', 'J', 'ARCHITECT', 'Q', 'BOSS', 'WILD',
    'WILD', 'K', 'Q', 'Q', 'J', 'A', 'A', 'Q',
    'J', 'A', 'A', 'AGENT', 'A', 'ARCHITECT', 'CASH', 'BOSS',
    'ARCHITECT', 'K', 'BOSS', 'AGENT', 'BOSS', 'HACKER', 'AGENT', 'WILD',
    'J', 'WILD', 'SOLDIER', 'K', 'K', 'SOLDIER', 'K', 'Q',
    'SOLDIER', 'WILD', 'BOSS', 'J',
  ],
  // Reel 5 (65 symbols)
  [
    'A', 'Q', 'A', 'AGENT', 'J', 'DIAMOND', 'J', 'CASH',
    'SOLDIER', 'AGENT', 'Q', 'Q', 'SOLDIER', 'SOLDIER', 'DIAMOND', 'ARCHITECT',
    'K', 'J', 'BOSS', 'WILD', 'J', 'BOSS', 'J', 'EMERALD',
    'HACKER', 'A', 'SOLDIER', 'HACKER', 'BOSS', 'K', 'SOLDIER', 'AGENT',
    'DIAMOND', 'Q', 'ARCHITECT', 'K', 'BOSS', 'WILD', 'J', 'CASH',
    'Q', 'EMERALD', 'ARCHITECT', 'A', 'WILD', 'A', 'WILD', 'J',
    'K', 'K', 'GOLD', 'HACKER', 'A', 'J', 'J', 'Q',
    'J', 'ARCHITECT', 'K', 'GOLD', 'J', 'BOSS', 'WILD', 'HACKER',
    'J',
  ],
];

// Math version 5, level 3: as level 2.
const fs3h = [
  // Reel 1 (51 symbols)
  [
    'BOSS', 'Q', 'J', 'J', 'J', 'Q', 'A', 'Q',
    'J', 'Q', 'CASH', 'Q', 'K', 'J', 'J', 'HACKER',
    'ARCHITECT', 'Q', 'Q', 'WILD', 'WILD', 'J', 'CASH', 'K',
    'BOSS', 'WILD', 'WILD', 'SOLDIER', 'K', 'AGENT', 'A', 'K',
    'K', 'A', 'CASH', 'J', 'SOLDIER', 'Q', 'J', 'Q',
    'Q', 'J', 'A', 'ARCHITECT', 'K', 'K', 'CASH', 'A',
    'A', 'WILD', 'J',
  ],
  // Reel 2 (51 symbols)
  [
    'J', 'J', 'A', 'Q', 'ARCHITECT', 'K', 'A', 'CASH',
    'Q', 'K', 'Q', 'K', 'HACKER', 'Q', 'J', 'BOSS',
    'Q', 'WILD', 'K', 'CASH', 'AGENT', 'ARCHITECT', 'Q', 'J',
    'J', 'SOLDIER', 'Q', 'K', 'WILD', 'WILD', 'J', 'CASH',
    'WILD', 'J', 'BOSS', 'Q', 'K', 'WILD', 'J', 'J',
    'A', 'J', 'J', 'CASH', 'SOLDIER', 'Q', 'A', 'K',
    'A', 'A', 'Q',
  ],
  // Reel 3 (51 symbols)
  [
    'WILD', 'K', 'CASH', 'AGENT', 'Q', 'WILD', 'A', 'A',
    'J', 'A', 'K', 'Q', 'HACKER', 'Q', 'CASH', 'J',
    'BOSS', 'Q', 'WILD', 'BOSS', 'J', 'K', 'Q', 'J',
    'Q', 'WILD', 'CASH', 'Q', 'J', 'Q', 'J', 'ARCHITECT',
    'SOLDIER', 'J', 'A', 'J', 'A', 'Q', 'CASH', 'K',
    'J', 'J', 'WILD', 'J', 'K', 'ARCHITECT', 'Q', 'K',
    'A', 'K', 'SOLDIER',
  ],
  // Reel 4 (54 symbols)
  [
    'HACKER', 'WILD', 'CASH', 'Q', 'HACKER', 'BOSS', 'A', 'A',
    'SOLDIER', 'J', 'SOLDIER', 'J', 'SOLDIER', 'ARCHITECT', 'WILD', 'CASH',
    'A', 'K', 'J', 'K', 'Q', 'Q', 'K', 'K',
    'Q', 'ARCHITECT', 'A', 'AGENT', 'CASH', 'K', 'K', 'AGENT',
    'Q', 'HACKER', 'J', 'HACKER', 'WILD', 'ARCHITECT', 'AGENT', 'SOLDIER',
    'J', 'CASH', 'WILD', 'A', 'WILD', 'J', 'Q', 'BOSS',
    'BOSS', 'SOLDIER', 'A', 'BOSS', 'BOSS', 'ARCHITECT',
  ],
  // Reel 5 (66 symbols)
  [
    'A', 'HACKER', 'K', 'BOSS', 'A', 'WILD', 'A', 'J',
    'GOLD', 'J', 'CASH', 'K', 'J', 'ARCHITECT', 'A', 'SOLDIER',
    'ARCHITECT', 'Q', 'J', 'EMERALD', 'BOSS', 'Q', 'J', 'HACKER',
    'A', 'BOSS', 'CASH', 'WILD', 'Q', 'AGENT', 'EMERALD', 'J',
    'Q', 'J', 'K', 'J', 'HACKER', 'BOSS', 'WILD', 'SOLDIER',
    'K', 'DIAMOND', 'WILD', 'CASH', 'J', 'SOLDIER', 'Q', 'ARCHITECT',
    'SOLDIER', 'K', 'HACKER', 'ARCHITECT', 'EMERALD', 'A', 'SOLDIER', 'BOSS',
    'AGENT', 'WILD', 'K', 'CASH', 'AGENT', 'J', 'J', 'DIAMOND',
    'Q', 'J',
  ],
];

// Math version 6 (freeze gems, swapped), level 1: as version 5 with the gems a little rarer.
const fs1i = [
  // Reel 1 (46 symbols)
  [
    'J', 'Q', 'WILD', 'J', 'K', 'K', 'A', 'J',
    'ARCHITECT', 'J', 'Q', 'K', 'A', 'CASH', 'J', 'Q',
    'K', 'Q', 'Q', 'SOLDIER', 'J', 'Q', 'J', 'BOSS',
    'J', 'ARCHITECT', 'SOLDIER', 'Q', 'AGENT', 'A', 'A', 'J',
    'A', 'BOSS', 'J', 'K', 'CASH', 'HACKER', 'K', 'Q',
    'A', 'J', 'Q', 'Q', 'WILD', 'K',
  ],
  // Reel 2 (48 symbols)
  [
    'Q', 'K', 'J', 'Q', 'ARCHITECT', 'SOLDIER', 'WILD', 'J',
    'ARCHITECT', 'A', 'K', 'J', 'J', 'J', 'Q', 'CASH',
    'BOSS', 'BOSS', 'WILD', 'A', 'J', 'Q', 'A', 'A',
    'K', 'K', 'WILD', 'AGENT', 'J', 'SOLDIER', 'A', 'J',
    'Q', 'J', 'Q', 'K', 'WILD', 'Q', 'Q', 'CASH',
    'K', 'HACKER', 'J', 'K', 'Q', 'A', 'Q', 'J',
  ],
  // Reel 3 (50 symbols)
  [
    'K', 'K', 'A', 'Q', 'WILD', 'K', 'J', 'A',
    'A', 'J', 'SOLDIER', 'Q', 'HACKER', 'K', 'WILD', 'Q',
    'WILD', 'AGENT', 'A', 'J', 'J', 'CASH', 'J', 'J',
    'A', 'BOSS', 'Q', 'WILD', 'Q', 'Q', 'J', 'K',
    'SOLDIER', 'J', 'J', 'K', 'WILD', 'K', 'J', 'Q',
    'Q', 'Q', 'ARCHITECT', 'BOSS', 'WILD', 'J', 'CASH', 'Q',
    'ARCHITECT', 'A',
  ],
  // Reel 4 (54 symbols)
  [
    'J', 'BOSS', 'WILD', 'SOLDIER', 'WILD', 'AGENT', 'A', 'BOSS',
    'WILD', 'AGENT', 'HACKER', 'K', 'J', 'SOLDIER', 'K', 'Q',
    'SOLDIER', 'Q', 'K', 'CASH', 'K', 'J', 'Q', 'AGENT',
    'ARCHITECT', 'ARCHITECT', 'Q', 'A', 'K', 'A', 'Q', 'J',
    'HACKER', 'SOLDIER', 'WILD', 'ARCHITECT', 'J', 'BOSS', 'SOLDIER', 'A',
    'ARCHITECT', 'HACKER', 'BOSS', 'A', 'WILD', 'J', 'CASH', 'A',
    'K', 'BOSS', 'HACKER', 'WILD', 'WILD', 'Q',
  ],
  // Reel 5 (57 symbols)
  [
    'BOSS', 'BOSS', 'HACKER', 'CASH', 'K', 'ARCHITECT', 'AGENT', 'K',
    'Q', 'DIAMOND', 'A', 'SOLDIER', 'ARCHITECT', 'WILD', 'A', 'ARCHITECT',
    'WILD', 'Q', 'J', 'Q', 'AGENT', 'WILD', 'J', 'SOLDIER',
    'J', 'Q', 'BOSS', 'HACKER', 'GOLD', 'A', 'WILD', 'Q',
    'CASH', 'K', 'SOLDIER', 'A', 'Q', 'HACKER', 'ARCHITECT', 'K',
    'WILD', 'HACKER', 'BOSS', 'AGENT', 'SOLDIER', 'J', 'WILD', 'DIAMOND',
    'K', 'J', 'WILD', 'A', 'SOLDIER', 'K', 'J', 'A',
    'BOSS',
  ],
];

// Math version 6, level 2.
const fs2i = [
  // Reel 1 (49 symbols)
  [
    'Q', 'J', 'SOLDIER', 'CASH', 'A', 'J', 'HACKER', 'WILD',
    'K', 'J', 'K', 'Q', 'CASH', 'A', 'J', 'Q',
    'A', 'Q', 'Q', 'J', 'BOSS', 'CASH', 'Q', 'WILD',
    'K', 'K', 'K', 'Q', 'ARCHITECT', 'K', 'CASH', 'SOLDIER',
    'J', 'J', 'ARCHITECT', 'J', 'Q', 'Q', 'A', 'CASH',
    'AGENT', 'A', 'Q', 'K', 'J', 'J', 'J', 'A',
    'BOSS',
  ],
  // Reel 2 (49 symbols)
  [
    'A', 'A', 'WILD', 'CASH', 'K', 'ARCHITECT', 'BOSS', 'K',
    'BOSS', 'K', 'Q', 'K', 'CASH', 'WILD', 'Q', 'A',
    'A', 'Q', 'J', 'J', 'J', 'CASH', 'ARCHITECT', 'Q',
    'K', 'A', 'J', 'J', 'J', 'J', 'CASH', 'Q',
    'J', 'K', 'J', 'AGENT', 'SOLDIER', 'Q', 'J', 'CASH',
    'J', 'SOLDIER', 'Q', 'Q', 'Q', 'Q', 'K', 'A',
    'HACKER',
  ],
  // Reel 3 (49 symbols)
  [
    'A', 'CASH', 'SOLDIER', 'Q', 'J', 'Q', 'J', 'AGENT',
    'BOSS', 'WILD', 'CASH', 'Q', 'A', 'K', 'HACKER', 'ARCHITECT',
    'A', 'BOSS', 'A', 'CASH', 'K', 'A', 'A', 'K',
    'Q', 'ARCHITECT', 'Q', 'J', 'CASH', 'J', 'Q', 'J',
    'Q', 'J', 'J', 'WILD', 'SOLDIER', 'CASH', 'K', 'J',
    'Q', 'K', 'Q', 'J', 'Q', 'J', 'J', 'K',
    'K',
  ],
  // Reel 4 (52 symbols)
  [
    'J', 'AGENT', 'CASH', 'A', 'ARCHITECT', 'A', 'SOLDIER', 'J',
    'BOSS', 'K', 'HACKER', 'Q', 'CASH', 'SOLDIER', 'BOSS', 'Q',
    'Q', 'Q', 'J', 'HACKER', 'ARCHITECT', 'Q', 'CASH', 'J',
    'A', 'ARCHITECT', 'K', 'A', 'AGENT', 'A', 'SOLDIER', 'K',
    'CASH', 'SOLDIER', 'HACKER', 'WILD', 'ARCHITECT', 'BOSS', 'AGENT', 'J',
    'WILD', 'HACKER', 'CASH', 'K', 'K', 'BOSS', 'K', 'Q',
    'SOLDIER', 'A', 'BOSS', 'J',
  ],
  // Reel 5 (59 symbols)
  [
    'WILD', 'Q', 'DIAMOND', 'ARCHITECT', 'J', 'SOLDIER', 'CASH', 'HACKER',
    'SOLDIER', 'SOLDIER', 'DIAMOND', 'J', 'SOLDIER', 'BOSS', 'A', 'WILD',
    'A', 'CASH', 'EMERALD', 'AGENT', 'K', 'BOSS', 'A', 'HACKER',
    'Q', 'BOSS', 'GOLD', 'BOSS', 'ARCHITECT', 'CASH', 'Q', 'AGENT',
    'K', 'HACKER', 'GOLD', 'A', 'J', 'A', 'ARCHITECT', 'J',
    'CASH', 'K', 'EMERALD', 'K', 'ARCHITECT', 'A', 'J', 'Q',
    'K', 'Q', 'DIAMOND', 'SOLDIER', 'CASH', 'K', 'J', 'BOSS',
    'AGENT', 'HACKER', 'Q',
  ],
];

// Math version 6, level 3.
const fs3i = [
  // Reel 1 (51 symbols)
  [
    'J', 'Q', 'CASH', 'J', 'J', 'A', 'J', 'Q',
    'J', 'Q', 'ARCHITECT', 'K', 'CASH', 'J', 'Q', 'ARCHITECT',
    'BOSS', 'Q', 'WILD', 'AGENT', 'J', 'A', 'CASH', 'K',
    'BOSS', 'WILD', 'Q', 'SOLDIER', 'K', 'HACKER', 'WILD', 'A',
    'CASH', 'K', 'A', 'J', 'Q', 'Q', 'J', 'Q',
    'Q', 'J', 'CASH', 'K', 'SOLDIER', 'K', 'K', 'A',
    'A', 'WILD', 'J',
  ],
  // Reel 2 (51 symbols)
  [
    'CASH', 'J', 'Q', 'Q', 'J', 'A', 'WILD', 'A',
    'J', 'K', 'CASH', 'K', 'ARCHITECT', 'J', 'K', 'BOSS',
    'Q', 'WILD', 'A', 'HACKER', 'CASH', 'SOLDIER', 'Q', 'K',
    'J', 'SOLDIER', 'Q', 'K', 'K', 'AGENT', 'CASH', 'J',
    'Q', 'J', 'J', 'Q', 'Q', 'WILD', 'J', 'J',
    'CASH', 'A', 'ARCHITECT', 'J', 'BOSS', 'Q', 'WILD', 'K',
    'A', 'A', 'Q',
  ],
  // Reel 3 (51 symbols)
  [
    'CASH', 'WILD', 'A', 'K', 'J', 'Q', 'BOSS', 'Q',
    'A', 'HACKER', 'CASH', 'Q', 'ARCHITECT', 'Q', 'K', 'K',
    'WILD', 'AGENT', 'J', 'J', 'CASH', 'Q', 'Q', 'J',
    'Q', 'WILD', 'A', 'J', 'Q', 'J', 'CASH', 'SOLDIER',
    'BOSS', 'J', 'A', 'J', 'A', 'Q', 'K', 'J',
    'CASH', 'J', 'WILD', 'J', 'K', 'ARCHITECT', 'Q', 'K',
    'A', 'K', 'SOLDIER',
  ],
  // Reel 4 (54 symbols)
  [
    'A', 'HACKER', 'A', 'CASH', 'J', 'HACKER', 'A', 'SOLDIER',
    'K', 'SOLDIER', 'J', 'BOSS', 'SOLDIER', 'CASH', 'K', 'Q',
    'K', 'J', 'Q', 'WILD', 'Q', 'K', 'ARCHITECT', 'CASH',
    'Q', 'HACKER', 'A', 'AGENT', 'K', 'K', 'AGENT', 'ARCHITECT',
    'BOSS', 'CASH', 'J', 'Q', 'AGENT', 'ARCHITECT', 'HACKER', 'SOLDIER',
    'J', 'WILD', 'A', 'CASH', 'WILD', 'J', 'Q', 'WILD',
    'BOSS', 'SOLDIER', 'A', 'BOSS', 'BOSS', 'ARCHITECT',
  ],
  // Reel 5 (60 symbols)
  [
    'GOLD', 'A', 'K', 'WILD', 'A', 'ARCHITECT', 'CASH', 'ARCHITECT',
    'K', 'BOSS', 'EMERALD', 'J', 'SOLDIER', 'AGENT', 'A', 'WILD',
    'HACKER', 'CASH', 'A', 'Q', 'DIAMOND', 'J', 'BOSS', 'K',
    'A', 'Q', 'J', 'BOSS', 'CASH', 'Q', 'DIAMOND', 'HACKER',
    'BOSS', 'WILD', 'SOLDIER', 'K', 'Q', 'Q', 'SOLDIER', 'CASH',
    'EMERALD', 'K', 'ARCHITECT', 'SOLDIER', 'HACKER', 'HACKER', 'ARCHITECT', 'A',
    'SOLDIER', 'BOSS', 'EMERALD', 'CASH', 'AGENT', 'WILD', 'K', 'AGENT',
    'J', 'J', 'Q', 'J',
  ],
];

// Math version 7 (automatic freeze), level 1: gold and emerald on reel 5.
const fs1j = [
  // Reel 1 (48 symbols)
  [
    'K', 'K', 'HACKER', 'A', 'J', 'ARCHITECT', 'J', 'CASH',
    'J', 'J', 'J', 'A', 'J', 'SOLDIER', 'A', 'Q',
    'CASH', 'K', 'J', 'Q', 'Q', 'WILD', 'K', 'A',
    'Q', 'CASH', 'Q', 'BOSS', 'K', 'J', 'ARCHITECT', 'AGENT',
    'Q', 'J', 'CASH', 'K', 'Q', 'A', 'K', 'J',
    'Q', 'BOSS', 'J', 'CASH', 'SOLDIER', 'Q', 'A', 'Q',
  ],
  // Reel 2 (49 symbols)
  [
    'Q', 'K', 'J', 'CASH', 'A', 'J', 'J', 'Q',
    'AGENT', 'A', 'J', 'Q', 'CASH', 'Q', 'J', 'J',
    'WILD', 'ARCHITECT', 'J', 'A', 'SOLDIER', 'CASH', 'ARCHITECT', 'SOLDIER',
    'HACKER', 'K', 'K', 'Q', 'WILD', 'A', 'CASH', 'J',
    'K', 'Q', 'Q', 'Q', 'A', 'K', 'J', 'CASH',
    'K', 'BOSS', 'K', 'BOSS', 'J', 'J', 'Q', 'Q',
    'A',
  ],
  // Reel 3 (49 symbols)
  [
    'K', 'K', 'K', 'J', 'Q', 'CASH', 'A', 'BOSS',
    'Q', 'SOLDIER', 'J', 'Q', 'Q', 'A', 'CASH', 'Q',
    'J', 'HACKER', 'K', 'A', 'A', 'AGENT', 'WILD', 'CASH',
    'Q', 'J', 'A', 'J', 'BOSS', 'J', 'K', 'K',
    'CASH', 'Q', 'J', 'Q', 'K', 'ARCHITECT', 'J', 'J',
    'J', 'CASH', 'A', 'SOLDIER', 'J', 'Q', 'WILD', 'ARCHITECT',
    'Q',
  ],
  // Reel 4 (52 symbols)
  [
    'J', 'WILD', 'BOSS', 'J', 'SOLDIER', 'A', 'BOSS', 'HACKER',
    'CASH', 'Q', 'ARCHITECT', 'J', 'Q', 'A', 'Q', 'J',
    'A', 'WILD', 'CASH', 'BOSS', 'ARCHITECT', 'BOSS', 'ARCHITECT', 'K',
    'K', 'K', 'J', 'BOSS', 'CASH', 'HACKER', 'A', 'HACKER',
    'SOLDIER', 'AGENT', 'J', 'HACKER', 'K', 'K', 'CASH', 'Q',
    'SOLDIER', 'SOLDIER', 'Q', 'K', 'Q', 'AGENT', 'ARCHITECT', 'AGENT',
    'CASH', 'A', 'SOLDIER', 'A',
  ],
  // Reel 5 (55 symbols)
  [
    'A', 'CASH', 'K', 'ARCHITECT', 'K', 'J', 'AGENT', 'Q',
    'Q', 'BOSS', 'Q', 'CASH', 'SOLDIER', 'AGENT', 'A', 'GOLD',
    'K', 'WILD', 'J', 'K', 'AGENT', 'Q', 'CASH', 'J',
    'A', 'Q', 'HACKER', 'A', 'HACKER', 'SOLDIER', 'SOLDIER', 'Q',
    'CASH', 'EMERALD', 'J', 'K', 'BOSS', 'A', 'J', 'HACKER',
    'SOLDIER', 'BOSS', 'K', 'CASH', 'ARCHITECT', 'BOSS', 'ARCHITECT', 'WILD',
    'SOLDIER', 'ARCHITECT', 'HACKER', 'EMERALD', 'BOSS', 'J', 'A',
  ],
];

// Math version 7, level 2: gold and emerald on reel 5.
const fs2j = [
  // Reel 1 (49 symbols)
  [
    'J', 'ARCHITECT', 'Q', 'CASH', 'AGENT', 'K', 'K', 'WILD',
    'J', 'K', 'WILD', 'K', 'A', 'J', 'J', 'WILD',
    'K', 'A', 'J', 'J', 'A', 'J', 'A', 'Q',
    'Q', 'Q', 'J', 'CASH', 'BOSS', 'WILD', 'K', 'K',
    'Q', 'J', 'Q', 'J', 'SOLDIER', 'ARCHITECT', 'A', 'Q',
    'J', 'BOSS', 'A', 'SOLDIER', 'WILD', 'Q', 'Q', 'Q',
    'HACKER',
  ],
  // Reel 2 (49 symbols)
  [
    'J', 'Q', 'CASH', 'K', 'K', 'BOSS', 'WILD', 'WILD',
    'J', 'K', 'WILD', 'A', 'K', 'A', 'Q', 'SOLDIER',
    'K', 'J', 'AGENT', 'K', 'J', 'Q', 'Q', 'Q',
    'WILD', 'J', 'CASH', 'J', 'J', 'Q', 'J', 'A',
    'J', 'HACKER', 'J', 'A', 'A', 'Q', 'SOLDIER', 'A',
    'Q', 'ARCHITECT', 'WILD', 'Q', 'J', 'ARCHITECT', 'Q', 'K',
    'BOSS',
  ],
  // Reel 3 (49 symbols)
  [
    'WILD', 'K', 'J', 'ARCHITECT', 'A', 'Q', 'BOSS', 'J',
    'J', 'J', 'K', 'K', 'CASH', 'Q', 'Q', 'K',
    'J', 'Q', 'WILD', 'BOSS', 'SOLDIER', 'Q', 'Q', 'K',
    'A', 'J', 'WILD', 'WILD', 'J', 'J', 'Q', 'A',
    'Q', 'A', 'ARCHITECT', 'SOLDIER', 'CASH', 'J', 'J', 'K',
    'HACKER', 'K', 'Q', 'WILD', 'J', 'A', 'A', 'AGENT',
    'Q',
  ],
  // Reel 4 (52 symbols)
  [
    'J', 'HACKER', 'A', 'Q', 'BOSS', 'SOLDIER', 'SOLDIER', 'WILD',
    'Q', 'BOSS', 'Q', 'K', 'ARCHITECT', 'J', 'BOSS', 'Q',
    'AGENT', 'A', 'J', 'SOLDIER', 'BOSS', 'J', 'Q', 'HACKER',
    'CASH', 'Q', 'SOLDIER', 'A', 'HACKER', 'WILD', 'ARCHITECT', 'A',
    'HACKER', 'WILD', 'AGENT', 'AGENT', 'K', 'A', 'K', 'SOLDIER',
    'A', 'K', 'J', 'K', 'BOSS', 'K', 'WILD', 'ARCHITECT',
    'ARCHITECT', 'J', 'CASH', 'WILD',
  ],
  // Reel 5 (56 symbols)
  [
    'A', 'K', 'ARCHITECT', 'A', 'ARCHITECT', 'K', 'EMERALD', 'WILD',
    'WILD', 'K', 'A', 'WILD', 'AGENT', 'ARCHITECT', 'K', 'BOSS',
    'SOLDIER', 'K', 'K', 'J', 'GOLD', 'Q', 'HACKER', 'Q',
    'CASH', 'WILD', 'HACKER', 'AGENT', 'J', 'WILD', 'BOSS', 'Q',
    'SOLDIER', 'J', 'EMERALD', 'A', 'BOSS', 'BOSS', 'J', 'SOLDIER',
    'J', 'Q', 'BOSS', 'HACKER', 'HACKER', 'A', 'SOLDIER', 'Q',
    'GOLD', 'Q', 'AGENT', 'A', 'CASH', 'J', 'SOLDIER', 'ARCHITECT',
  ],
];

// Math version 7, level 3: gold on reel 5.
const fs3j = [
  // Reel 1 (51 symbols)
  [
    'WILD', 'K', 'ARCHITECT', 'A', 'J', 'CASH', 'J', 'A',
    'Q', 'Q', 'Q', 'Q', 'K', 'J', 'K', 'WILD',
    'K', 'CASH', 'A', 'ARCHITECT', 'WILD', 'SOLDIER', 'J', 'BOSS',
    'K', 'J', 'J', 'A', 'WILD', 'CASH', 'J', 'Q',
    'A', 'K', 'SOLDIER', 'HACKER', 'J', 'BOSS', 'K', 'Q',
    'Q', 'CASH', 'Q', 'WILD', 'Q', 'J', 'Q', 'AGENT',
    'J', 'J', 'A',
  ],
  // Reel 2 (51 symbols)
  [
    'CASH', 'A', 'Q', 'WILD', 'J', 'A', 'A', 'Q',
    'J', 'WILD', 'K', 'K', 'CASH', 'Q', 'WILD', 'ARCHITECT',
    'K', 'HACKER', 'BOSS', 'AGENT', 'J', 'Q', 'WILD', 'SOLDIER',
    'CASH', 'SOLDIER', 'J', 'Q', 'K', 'J', 'J', 'A',
    'J', 'K', 'A', 'J', 'CASH', 'K', 'J', 'BOSS',
    'WILD', 'Q', 'Q', 'J', 'K', 'J', 'Q', 'ARCHITECT',
    'Q', 'Q', 'A',
  ],
  // Reel 3 (51 symbols)
  [
    'Q', 'WILD', 'J', 'A', 'SOLDIER', 'WILD', 'AGENT', 'J',
    'CASH', 'J', 'SOLDIER', 'Q', 'BOSS', 'Q', 'HACKER', 'Q',
    'K', 'Q', 'Q', 'K', 'CASH', 'K', 'A', 'J',
    'J', 'ARCHITECT', 'A', 'Q', 'Q', 'J', 'A', 'K',
    'CASH', 'J', 'K', 'WILD', 'WILD', 'ARCHITECT', 'Q', 'BOSS',
    'K', 'J', 'A', 'J', 'CASH', 'A', 'Q', 'WILD',
    'K', 'J', 'J',
  ],
  // Reel 4 (54 symbols)
  [
    'Q', 'ARCHITECT', 'K', 'WILD', 'J', 'J', 'WILD', 'K',
    'WILD', 'BOSS', 'CASH', 'SOLDIER', 'BOSS', 'Q', 'ARCHITECT', 'SOLDIER',
    'AGENT', 'A', 'ARCHITECT', 'WILD', 'J', 'HACKER', 'Q', 'CASH',
    'HACKER', 'ARCHITECT', 'Q', 'A', 'A', 'Q', 'K', 'AGENT',
    'SOLDIER', 'HACKER', 'SOLDIER', 'A', 'CASH', 'A', 'HACKER', 'K',
    'BOSS', 'A', 'Q', 'BOSS', 'AGENT', 'SOLDIER', 'BOSS', 'K',
    'J', 'CASH', 'WILD', 'K', 'J', 'J',
  ],
  // Reel 5 (55 symbols)
  [
    'K', 'BOSS', 'J', 'CASH', 'SOLDIER', 'SOLDIER', 'J', 'Q',
    'HACKER', 'Q', 'K', 'Q', 'SOLDIER', 'WILD', 'J', 'K',
    'CASH', 'A', 'HACKER', 'Q', 'J', 'A', 'K', 'HACKER',
    'ARCHITECT', 'ARCHITECT', 'WILD', 'J', 'SOLDIER', 'CASH', 'BOSS', 'J',
    'K', 'AGENT', 'A', 'AGENT', 'A', 'A', 'BOSS', 'Q',
    'WILD', 'SOLDIER', 'GOLD', 'CASH', 'A', 'AGENT', 'BOSS', 'WILD',
    'ARCHITECT', 'ARCHITECT', 'K', 'HACKER', 'Q', 'WILD', 'BOSS',
  ],
];

// Math version 8 (automatic freeze, swapped), level 1: gold and emerald on reel 5.
const fs1k = [
  // Reel 1 (46 symbols)
  [
    'A', 'HACKER', 'J', 'WILD', 'ARCHITECT', 'A', 'AGENT', 'J',
    'K', 'J', 'J', 'WILD', 'J', 'ARCHITECT', 'BOSS', 'K',
    'K', 'J', 'Q', 'CASH', 'Q', 'K', 'Q', 'A',
    'Q', 'Q', 'J', 'K', 'J', 'SOLDIER', 'A', 'Q',
    'J', 'K', 'Q', 'A', 'K', 'J', 'Q', 'BOSS',
    'J', 'SOLDIER', 'CASH', 'Q', 'A', 'Q',
  ],
  // Reel 2 (48 symbols)
  [
    'K', 'J', 'Q', 'J', 'WILD', 'SOLDIER', 'BOSS', 'WILD',
    'J', 'Q', 'Q', 'K', 'A', 'K', 'J', 'J',
    'AGENT', 'HACKER', 'J', 'A', 'J', 'ARCHITECT', 'CASH', 'J',
    'WILD', 'Q', 'K', 'Q', 'WILD', 'K', 'Q', 'ARCHITECT',
    'K', 'Q', 'Q', 'A', 'K', 'J', 'A', 'BOSS',
    'A', 'SOLDIER', 'J', 'J', 'Q', 'Q', 'CASH', 'A',
  ],
  // Reel 3 (50 symbols)
  [
    'Q', 'Q', 'K', 'J', 'SOLDIER', 'SOLDIER', 'Q', 'WILD',
    'WILD', 'J', 'Q', 'J', 'HACKER', 'WILD', 'Q', 'BOSS',
    'A', 'CASH', 'A', 'ARCHITECT', 'Q', 'A', 'BOSS', 'A',
    'J', 'Q', 'K', 'J', 'K', 'J', 'J', 'J',
    'K', 'K', 'K', 'ARCHITECT', 'WILD', 'K', 'A', 'J',
    'Q', 'J', 'CASH', 'A', 'AGENT', 'J', 'Q', 'WILD',
    'WILD', 'Q',
  ],
  // Reel 4 (54 symbols)
  [
    'HACKER', 'CASH', 'AGENT', 'BOSS', 'BOSS', 'Q', 'HACKER', 'Q',
    'BOSS', 'Q', 'WILD', 'J', 'J', 'SOLDIER', 'SOLDIER', 'K',
    'J', 'SOLDIER', 'ARCHITECT', 'BOSS', 'J', 'HACKER', 'J', 'SOLDIER',
    'AGENT', 'ARCHITECT', 'A', 'AGENT', 'CASH', 'A', 'K', 'Q',
    'SOLDIER', 'K', 'A', 'WILD', 'BOSS', 'WILD', 'J', 'K',
    'A', 'A', 'Q', 'ARCHITECT', 'WILD', 'K', 'K', 'Q',
    'WILD', 'HACKER', 'WILD', 'WILD', 'ARCHITECT', 'A',
  ],
  // Reel 5 (57 symbols)
  [
    'A', 'WILD', 'J', 'HACKER', 'Q', 'Q', 'K', 'J',
    'EMERALD', 'A', 'SOLDIER', 'WILD', 'A', 'SOLDIER', 'J', 'A',
    'A', 'WILD', 'K', 'HACKER', 'WILD', 'Q', 'BOSS', 'K',
    'Q', 'CASH', 'Q', 'EMERALD', 'BOSS', 'K', 'WILD', 'WILD',
    'WILD', 'HACKER', 'ARCHITECT', 'Q', 'J', 'K', 'SOLDIER', 'A',
    'J', 'AGENT', 'ARCHITECT', 'SOLDIER', 'K', 'HACKER', 'GOLD', 'BOSS',
    'AGENT', 'BOSS', 'ARCHITECT', 'ARCHITECT', 'AGENT', 'SOLDIER', 'CASH', 'J',
    'BOSS',
  ],
];

// Math version 8, level 2: gold and emerald on reel 5.
const fs2k = [
  // Reel 1 (49 symbols)
  [
    'WILD', 'CASH', 'Q', 'J', 'Q', 'J', 'A', 'K',
    'K', 'HACKER', 'CASH', 'J', 'J', 'J', 'Q', 'Q',
    'K', 'J', 'A', 'CASH', 'J', 'A', 'Q', 'Q',
    'Q', 'J', 'SOLDIER', 'A', 'CASH', 'K', 'K', 'ARCHITECT',
    'J', 'BOSS', 'WILD', 'K', 'A', 'CASH', 'SOLDIER', 'Q',
    'J', 'A', 'K', 'BOSS', 'AGENT', 'Q', 'Q', 'J',
    'ARCHITECT',
  ],
  // Reel 2 (49 symbols)
  [
    'Q', 'CASH', 'Q', 'A', 'AGENT', 'Q', 'J', 'BOSS',
    'WILD', 'K', 'CASH', 'J', 'A', 'ARCHITECT', 'WILD', 'J',
    'HACKER', 'K', 'K', 'CASH', 'ARCHITECT', 'Q', 'Q', 'Q',
    'J', 'J', 'J', 'Q', 'CASH', 'J', 'A', 'J',
    'K', 'J', 'K', 'K', 'Q', 'CASH', 'A', 'SOLDIER',
    'J', 'SOLDIER', 'A', 'Q', 'J', 'BOSS', 'Q', 'K',
    'A',
  ],
  // Reel 3 (49 symbols)
  [
    'K', 'J', 'SOLDIER', 'CASH', 'A', 'J', 'J', 'J',
    'A', 'Q', 'WILD', 'HACKER', 'CASH', 'Q', 'A', 'AGENT',
    'BOSS', 'Q', 'J', 'Q', 'A', 'CASH', 'K', 'A',
    'J', 'ARCHITECT', 'K', 'J', 'J', 'Q', 'CASH', 'BOSS',
    'Q', 'K', 'SOLDIER', 'K', 'J', 'J', 'K', 'CASH',
    'Q', 'Q', 'Q', 'WILD', 'J', 'K', 'A', 'ARCHITECT',
    'Q',
  ],
  // Reel 4 (52 symbols)
  [
    'A', 'CASH', 'AGENT', 'Q', 'J', 'Q', 'Q', 'HACKER',
    'Q', 'SOLDIER', 'BOSS', 'CASH', 'J', 'AGENT', 'ARCHITECT', 'K',
    'ARCHITECT', 'BOSS', 'SOLDIER', 'J', 'J', 'CASH', 'Q', 'ARCHITECT',
    'SOLDIER', 'A', 'A', 'HACKER', 'WILD', 'A', 'A', 'CASH',
    'ARCHITECT', 'HACKER', 'BOSS', 'K', 'Q', 'A', 'K', 'BOSS',
    'K', 'CASH', 'K', 'J', 'HACKER', 'BOSS', 'K', 'AGENT',
    'SOLDIER', 'SOLDIER', 'J', 'WILD',
  ],
  // Reel 5 (56 symbols)
  [
    'SOLDIER', 'K', 'Q', 'K', 'GOLD', 'K', 'SOLDIER', 'SOLDIER',
    'CASH', 'K', 'K', 'WILD', 'Q', 'HACKER', 'Q', 'Q',
    'K', 'J', 'GOLD', 'CASH', 'A', 'A', 'A', 'AGENT',
    'BOSS', 'HACKER', 'AGENT', 'A', 'SOLDIER', 'CASH', 'ARCHITECT', 'WILD',
    'EMERALD', 'J', 'AGENT', 'BOSS', 'HACKER', 'J', 'SOLDIER', 'J',
    'CASH', 'Q', 'BOSS', 'ARCHITECT', 'ARCHITECT', 'A', 'EMERALD', 'BOSS',
    'J', 'Q', 'HACKER', 'CASH', 'A', 'J', 'BOSS', 'ARCHITECT',
  ],
];

// Math version 8, level 3: gold on reel 5.
const fs3k = [
  // Reel 1 (51 symbols)
  [
    'A', 'Q', 'WILD', 'J', 'WILD', 'ARCHITECT', 'Q', 'CASH',
    'Q', 'K', 'ARCHITECT', 'Q', 'J', 'K', 'WILD', 'A',
    'A', 'CASH', 'SOLDIER', 'AGENT', 'BOSS', 'J', 'K', 'K',
    'J', 'J', 'K', 'CASH', 'J', 'WILD', 'J', 'A',
    'K', 'SOLDIER', 'Q', 'J', 'BOSS', 'CASH', 'K', 'Q',
    'Q', 'Q', 'A', 'Q', 'J', 'Q', 'HACKER', 'CASH',
    'J', 'J', 'A',
  ],
  // Reel 2 (51 symbols)
  [
    'J', 'Q', 'A', 'CASH', 'SOLDIER', 'A', 'Q', 'J',
    'K', 'K', 'K', 'WILD', 'BOSS', 'CASH', 'Q', 'A',
    'K', 'HACKER', 'Q', 'J', 'Q', 'ARCHITECT', 'BOSS', 'CASH',
    'SOLDIER', 'J', 'AGENT', 'Q', 'J', 'J', 'A', 'J',
    'K', 'CASH', 'WILD', 'J', 'K', 'J', 'A', 'WILD',
    'WILD', 'Q', 'J', 'CASH', 'K', 'J', 'Q', 'ARCHITECT',
    'Q', 'Q', 'A',
  ],
  // Reel 3 (51 symbols)
  [
    'CASH', 'Q', 'WILD', 'A', 'BOSS', 'Q', 'A', 'J',
    'J', 'K', 'CASH', 'Q', 'A', 'Q', 'K', 'SOLDIER',
    'J', 'Q', 'Q', 'J', 'CASH', 'K', 'WILD', 'J',
    'J', 'SOLDIER', 'HACKER', 'A', 'Q', 'ARCHITECT', 'CASH', 'A',
    'K', 'WILD', 'K', 'AGENT', 'WILD', 'ARCHITECT', 'Q', 'BOSS',
    'CASH', 'K', 'J', 'K', 'J', 'A', 'Q', 'J',
    'Q', 'J', 'J',
  ],
  // Reel 4 (54 symbols)
  [
    'SOLDIER', 'A', 'Q', 'AGENT', 'CASH', 'J', 'WILD', 'SOLDIER',
    'WILD', 'BOSS', 'J', 'Q', 'J', 'ARCHITECT', 'CASH', 'SOLDIER',
    'K', 'K', 'HACKER', 'K', 'AGENT', 'ARCHITECT', 'BOSS', 'ARCHITECT',
    'CASH', 'ARCHITECT', 'Q', 'BOSS', 'A', 'Q', 'WILD', 'AGENT',
    'HACKER', 'HACKER', 'CASH', 'SOLDIER', 'A', 'A', 'Q', 'K',
    'BOSS', 'A', 'Q', 'BOSS', 'CASH', 'HACKER', 'SOLDIER', 'A',
    'K', 'J', 'WILD', 'K', 'J', 'J',
  ],
  // Reel 5 (55 symbols)
  [
    'A', 'CASH', 'BOSS', 'Q', 'J', 'J', 'A', 'SOLDIER',
    'Q', 'Q', 'AGENT', 'CASH', 'K', 'K', 'J', 'K',
    'GOLD', 'A', 'ARCHITECT', 'Q', 'J', 'K', 'CASH', 'AGENT',
    'SOLDIER', 'ARCHITECT', 'ARCHITECT', 'WILD', 'J', 'BOSS', 'SOLDIER', 'J',
    'CASH', 'K', 'BOSS', 'HACKER', 'AGENT', 'HACKER', 'A', 'BOSS',
    'Q', 'WILD', 'CASH', 'SOLDIER', 'A', 'HACKER', 'A', 'WILD',
    'ARCHITECT', 'SOLDIER', 'K', 'HACKER', 'Q', 'WILD', 'BOSS',
  ],
];

// Math version 9, level 1: wilds and multipliers; emerald on reel 5.
const fs1l = [
  // Reel 1 (46 symbols)
  [
    'J', 'BOSS', 'ARCHITECT', 'J', 'Q', 'J', 'CASH', 'WILD',
    'J', 'J', 'SOLDIER', 'K', 'BOSS', 'K', 'Q', 'Q',
    'K', 'Q', 'A', 'K', 'Q', 'CASH', 'J', 'J',
    'ARCHITECT', 'A', 'K', 'A', 'HACKER', 'AGENT', 'SOLDIER', 'J',
    'A', 'J', 'K', 'A', 'CASH', 'A', 'Q', 'J',
    'Q', 'Q', 'Q', 'K', 'J', 'Q',
  ],
  // Reel 2 (47 symbols)
  [
    'J', 'K', 'K', 'A', 'Q', 'K', 'J', 'J',
    'J', 'CASH', 'Q', 'BOSS', 'J', 'A', 'Q', 'J',
    'J', 'J', 'J', 'Q', 'Q', 'J', 'BOSS', 'K',
    'CASH', 'WILD', 'SOLDIER', 'HACKER', 'A', 'ARCHITECT', 'A', 'Q',
    'K', 'Q', 'Q', 'AGENT', 'Q', 'K', 'Q', 'CASH',
    'A', 'ARCHITECT', 'J', 'WILD', 'K', 'SOLDIER', 'A',
  ],
  // Reel 3 (48 symbols)
  [
    'Q', 'CASH', 'J', 'AGENT', 'A', 'Q', 'K', 'J',
    'WILD', 'A', 'WILD', 'J', 'Q', 'A', 'BOSS', 'Q',
    'WILD', 'CASH', 'K', 'J', 'Q', 'J', 'SOLDIER', 'ARCHITECT',
    'K', 'A', 'J', 'K', 'K', 'HACKER', 'J', 'J',
    'K', 'CASH', 'J', 'Q', 'BOSS', 'A', 'A', 'J',
    'SOLDIER', 'Q', 'K', 'Q', 'Q', 'Q', 'ARCHITECT', 'J',
  ],
  // Reel 4 (51 symbols)
  [
    'A', 'Q', 'J', 'Q', 'AGENT', 'AGENT', 'BOSS', 'Q',
    'BOSS', 'J', 'J', 'BOSS', 'SOLDIER', 'K', 'CASH', 'J',
    'A', 'SOLDIER', 'A', 'ARCHITECT', 'SOLDIER', 'K', 'HACKER', 'WILD',
    'K', 'WILD', 'A', 'A', 'HACKER', 'BOSS', 'ARCHITECT', 'CASH',
    'HACKER', 'Q', 'J', 'K', 'SOLDIER', 'K', 'HACKER', 'J',
    'K', 'AGENT', 'BOSS', 'SOLDIER', 'Q', 'A', 'ARCHITECT', 'WILD',
    'CASH', 'Q', 'ARCHITECT',
  ],
  // Reel 5 (53 symbols)
  [
    'SOLDIER', 'A', 'K', 'K', 'SOLDIER', 'BOSS', 'CASH', 'HACKER',
    'K', 'A', 'J', 'SOLDIER', 'ARCHITECT', 'HACKER', 'A', 'Q',
    'WILD', 'EMERALD', 'BOSS', 'Q', 'HACKER', 'J', 'K', 'BOSS',
    'CASH', 'Q', 'A', 'J', 'K', 'WILD', 'K', 'ARCHITECT',
    'AGENT', 'BOSS', 'J', 'Q', 'SOLDIER', 'AGENT', 'Q', 'BOSS',
    'ARCHITECT', 'CASH', 'WILD', 'EMERALD', 'A', 'AGENT', 'Q', 'J',
    'SOLDIER', 'J', 'ARCHITECT', 'A', 'HACKER',
  ],
];

// Math version 9, level 2: wilds and multipliers; emerald on reel 5.
const fs2l = [
  // Reel 1 (48 symbols)
  [
    'J', 'K', 'J', 'J', 'J', 'A', 'A', 'K',
    'A', 'J', 'K', 'J', 'CASH', 'Q', 'J', 'J',
    'HACKER', 'A', 'A', 'Q', 'AGENT', 'BOSS', 'Q', 'J',
    'Q', 'ARCHITECT', 'Q', 'J', 'CASH', 'A', 'BOSS', 'K',
    'K', 'Q', 'WILD', 'SOLDIER', 'Q', 'WILD', 'ARCHITECT', 'J',
    'SOLDIER', 'K', 'Q', 'K', 'CASH', 'Q', 'Q', 'WILD',
  ],
  // Reel 2 (48 symbols)
  [
    'CASH', 'Q', 'A', 'A', 'WILD', 'K', 'ARCHITECT', 'Q',
    'Q', 'K', 'J', 'K', 'J', 'J', 'J', 'Q',
    'CASH', 'SOLDIER', 'Q', 'A', 'J', 'J', 'J', 'A',
    'K', 'J', 'J', 'WILD', 'Q', 'AGENT', 'SOLDIER', 'BOSS',
    'CASH', 'BOSS', 'J', 'HACKER', 'A', 'Q', 'K', 'K',
    'WILD', 'Q', 'Q', 'K', 'A', 'J', 'Q', 'ARCHITECT',
  ],
  // Reel 3 (48 symbols)
  [
    'J', 'WILD', 'K', 'BOSS', 'J', 'Q', 'ARCHITECT', 'Q',
    'J', 'CASH', 'SOLDIER', 'Q', 'A', 'A', 'K', 'Q',
    'Q', 'A', 'J', 'Q', 'SOLDIER', 'A', 'AGENT', 'A',
    'K', 'CASH', 'J', 'HACKER', 'Q', 'K', 'Q', 'J',
    'BOSS', 'J', 'ARCHITECT', 'J', 'A', 'WILD', 'J', 'J',
    'K', 'CASH', 'Q', 'Q', 'J', 'K', 'K', 'WILD',
  ],
  // Reel 4 (51 symbols)
  [
    'A', 'BOSS', 'SOLDIER', 'ARCHITECT', 'K', 'HACKER', 'BOSS', 'Q',
    'BOSS', 'CASH', 'J', 'K', 'SOLDIER', 'HACKER', 'K', 'Q',
    'BOSS', 'WILD', 'K', 'SOLDIER', 'J', 'ARCHITECT', 'J', 'BOSS',
    'HACKER', 'HACKER', 'CASH', 'Q', 'Q', 'Q', 'AGENT', 'WILD',
    'WILD', 'ARCHITECT', 'J', 'AGENT', 'AGENT', 'J', 'A', 'J',
    'A', 'A', 'A', 'CASH', 'A', 'ARCHITECT', 'SOLDIER', 'Q',
    'K', 'SOLDIER', 'K',
  ],
  // Reel 5 (53 symbols)
  [
    'HACKER', 'Q', 'ARCHITECT', 'ARCHITECT', 'WILD', 'A', 'J', 'A',
    'CASH', 'K', 'BOSS', 'J', 'J', 'ARCHITECT', 'A', 'K',
    'K', 'J', 'HACKER', 'AGENT', 'EMERALD', 'WILD', 'Q', 'Q',
    'K', 'BOSS', 'CASH', 'K', 'ARCHITECT', 'SOLDIER', 'J', 'A',
    'HACKER', 'WILD', 'SOLDIER', 'HACKER', 'AGENT', 'SOLDIER', 'SOLDIER', 'BOSS',
    'SOLDIER', 'BOSS', 'BOSS', 'CASH', 'A', 'AGENT', 'EMERALD', 'A',
    'J', 'Q', 'Q', 'Q', 'K',
  ],
];

// Math version 9, level 3: wilds and multipliers; no gem.
const fs3l = [
  // Reel 1 (50 symbols)
  [
    'Q', 'K', 'K', 'J', 'Q', 'ARCHITECT', 'WILD', 'Q',
    'Q', 'CASH', 'J', 'SOLDIER', 'K', 'K', 'J', 'J',
    'Q', 'A', 'A', 'Q', 'K', 'CASH', 'J', 'WILD',
    'A', 'J', 'Q', 'A', 'Q', 'WILD', 'HACKER', 'ARCHITECT',
    'K', 'CASH', 'J', 'J', 'AGENT', 'BOSS', 'J', 'Q',
    'SOLDIER', 'BOSS', 'WILD', 'Q', 'A', 'CASH', 'A', 'K',
    'J', 'J',
  ],
  // Reel 2 (50 symbols)
  [
    'K', 'AGENT', 'J', 'CASH', 'A', 'J', 'J', 'K',
    'BOSS', 'WILD', 'J', 'J', 'WILD', 'J', 'Q', 'CASH',
    'Q', 'K', 'BOSS', 'K', 'Q', 'J', 'J', 'Q',
    'A', 'A', 'A', 'CASH', 'HACKER', 'ARCHITECT', 'J', 'K',
    'Q', 'Q', 'J', 'Q', 'ARCHITECT', 'K', 'A', 'CASH',
    'K', 'Q', 'Q', 'SOLDIER', 'SOLDIER', 'WILD', 'J', 'Q',
    'A', 'WILD',
  ],
  // Reel 3 (50 symbols)
  [
    'J', 'K', 'J', 'Q', 'J', 'Q', 'CASH', 'WILD',
    'Q', 'J', 'ARCHITECT', 'ARCHITECT', 'A', 'A', 'BOSS', 'J',
    'K', 'Q', 'CASH', 'BOSS', 'A', 'J', 'SOLDIER', 'Q',
    'J', 'K', 'J', 'AGENT', 'WILD', 'K', 'CASH', 'HACKER',
    'J', 'A', 'SOLDIER', 'J', 'A', 'WILD', 'K', 'WILD',
    'Q', 'A', 'CASH', 'Q', 'J', 'K', 'Q', 'K',
    'Q', 'Q',
  ],
  // Reel 4 (53 symbols)
  [
    'Q', 'WILD', 'CASH', 'J', 'A', 'WILD', 'AGENT', 'HACKER',
    'A', 'J', 'Q', 'J', 'K', 'K', 'HACKER', 'CASH',
    'BOSS', 'BOSS', 'AGENT', 'SOLDIER', 'Q', 'Q', 'A', 'ARCHITECT',
    'J', 'SOLDIER', 'K', 'A', 'CASH', 'K', 'WILD', 'K',
    'Q', 'SOLDIER', 'J', 'AGENT', 'HACKER', 'HACKER', 'A', 'BOSS',
    'ARCHITECT', 'CASH', 'K', 'SOLDIER', 'WILD', 'Q', 'A', 'J',
    'ARCHITECT', 'ARCHITECT', 'BOSS', 'SOLDIER', 'BOSS',
  ],
  // Reel 5 (53 symbols)
  [
    'BOSS', 'HACKER', 'HACKER', 'Q', 'K', 'WILD', 'ARCHITECT', 'Q',
    'A', 'AGENT', 'J', 'CASH', 'SOLDIER', 'A', 'ARCHITECT', 'SOLDIER',
    'HACKER', 'K', 'BOSS', 'SOLDIER', 'J', 'AGENT', 'Q', 'K',
    'CASH', 'WILD', 'BOSS', 'A', 'K', 'Q', 'A', 'Q',
    'SOLDIER', 'A', 'J', 'SOLDIER', 'AGENT', 'CASH', 'K', 'ARCHITECT',
    'HACKER', 'BOSS', 'ARCHITECT', 'A', 'WILD', 'Q', 'J', 'J',
    'BOSS', 'WILD', 'CASH', 'K', 'J',
  ],
];

module.exports = { base, baseRich, fs1, fs2, fs3, fs2b, fs3b, baseG, baseRichG, fs1g, fs2g, fs3g, fs2gb, fs3gb, fs1h, fs2h, fs3h, fs1i, fs2i, fs3i, fs1j, fs2j, fs3j, fs1k, fs2k, fs3k, fs1l, fs2l, fs3l };
