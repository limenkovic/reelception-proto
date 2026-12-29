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
  // Reel 1 (50 symbols)
  [
    'A', 'K', 'BOSS', 'K', 'J', 'K', 'K', 'J',
    'J', 'K', 'A', 'K', 'WILD', 'HACKER', 'A', 'K',
    'CASH', 'A', 'K', 'Q', 'K', 'A', 'Q', 'A',
    'WILD', 'K', 'K', 'K', 'K', 'K', 'A', 'A',
    'A', 'ARCHITECT', 'J', 'K', 'A', 'A', 'K', 'A',
    'SOLDIER', 'CASH', 'A', 'AGENT', 'A', 'K', 'K', 'A',
    'WILD', 'A',
  ],
  // Reel 2 (51 symbols)
  [
    'BOSS', 'K', 'J', 'A', 'ARCHITECT', 'K', 'A', 'SOLDIER',
    'A', 'A', 'A', 'Q', 'A', 'K', 'K', 'K',
    'K', 'WILD', 'CASH', 'K', 'J', 'A', 'K', 'K',
    'K', 'A', 'J', 'AGENT', 'WILD', 'K', 'A', 'K',
    'Q', 'J', 'K', 'A', 'K', 'K', 'WILD', 'WILD',
    'A', 'A', 'A', 'CASH', 'HACKER', 'K', 'A', 'K',
    'A', 'A', 'K',
  ],
  // Reel 3 (51 symbols)
  [
    'K', 'A', 'K', 'K', 'K', 'K', 'A', 'A',
    'WILD', 'SOLDIER', 'J', 'HACKER', 'WILD', 'K', 'CASH', 'A',
    'J', 'A', 'WILD', 'ARCHITECT', 'A', 'K', 'K', 'K',
    'Q', 'A', 'J', 'K', 'A', 'K', 'A', 'K',
    'A', 'A', 'K', 'K', 'A', 'WILD', 'A', 'CASH',
    'K', 'A', 'A', 'K', 'BOSS', 'J', 'AGENT', 'K',
    'K', 'Q', 'A',
  ],
  // Reel 4 (47 symbols)
  [
    'A', 'K', 'A', 'CASH', 'A', 'K', 'K', 'K',
    'BOSS', 'K', 'K', 'WILD', 'K', 'SOLDIER', 'A', 'J',
    'A', 'SOLDIER', 'A', 'K', 'A', 'K', 'J', 'K',
    'K', 'BOSS', 'CASH', 'A', 'ARCHITECT', 'A', 'K', 'Q',
    'A', 'A', 'AGENT', 'J', 'A', 'K', 'HACKER', 'K',
    'A', 'K', 'A', 'Q', 'WILD', 'WILD', 'K',
  ],
  // Reel 5 (48 symbols)
  [
    'K', 'CASH', 'K', 'A', 'ARCHITECT', 'A', 'K', 'K',
    'A', 'WILD', 'DIAMOND', 'A', 'WILD', 'K', 'SOLDIER', 'J',
    'A', 'WILD', 'K', 'HACKER', 'K', 'J', 'DIAMOND', 'Q',
    'A', 'CASH', 'K', 'A', 'J', 'K', 'A', 'Q',
    'A', 'BOSS', 'GOLD', 'A', 'K', 'BOSS', 'SOLDIER', 'K',
    'AGENT', 'A', 'A', 'K', 'K', 'A', 'GOLD', 'A',
  ],
];

// Math version 5, level 2: wilds and multipliers on every reel; gold, diamond and emerald on reel 5.
const fs2h = [
  // Reel 1 (47 symbols)
  [
    'Q', 'J', 'SOLDIER', 'A', 'J', 'HACKER', 'CASH', 'WILD',
    'K', 'J', 'K', 'Q', 'A', 'J', 'Q', 'A',
    'Q', 'Q', 'J', 'BOSS', 'Q', 'CASH', 'WILD', 'K',
    'K', 'K', 'Q', 'ARCHITECT', 'K', 'SOLDIER', 'J', 'J',
    'ARCHITECT', 'J', 'Q', 'Q', 'CASH', 'A', 'AGENT', 'A',
    'Q', 'K', 'J', 'J', 'J', 'A', 'BOSS',
  ],
  // Reel 2 (47 symbols)
  [
    'A', 'A', 'WILD', 'K', 'ARCHITECT', 'CASH', 'BOSS', 'K',
    'BOSS', 'K', 'Q', 'K', 'WILD', 'Q', 'A', 'A',
    'Q', 'J', 'J', 'J', 'CASH', 'ARCHITECT', 'Q', 'K',
    'A', 'J', 'J', 'J', 'J', 'Q', 'J', 'K',
    'J', 'AGENT', 'SOLDIER', 'CASH', 'Q', 'J', 'J', 'SOLDIER',
    'Q', 'Q', 'Q', 'Q', 'K', 'A', 'HACKER',
  ],
  // Reel 3 (47 symbols)
  [
    'A', 'CASH', 'SOLDIER', 'Q', 'J', 'Q', 'J', 'AGENT',
    'BOSS', 'WILD', 'Q', 'A', 'K', 'HACKER', 'ARCHITECT', 'A',
    'CASH', 'BOSS', 'A', 'K', 'A', 'A', 'K', 'Q',
    'ARCHITECT', 'Q', 'J', 'J', 'Q', 'J', 'Q', 'CASH',
    'J', 'J', 'WILD', 'SOLDIER', 'K', 'J', 'Q', 'K',
    'Q', 'J', 'Q', 'J', 'J', 'K', 'K',
  ],
  // Reel 4 (50 symbols)
  [
    'J', 'AGENT', 'A', 'CASH', 'ARCHITECT', 'A', 'SOLDIER', 'J',
    'BOSS', 'K', 'HACKER', 'Q', 'SOLDIER', 'BOSS', 'Q', 'Q',
    'Q', 'J', 'HACKER', 'CASH', 'ARCHITECT', 'Q', 'J', 'A',
    'ARCHITECT', 'K', 'A', 'AGENT', 'A', 'SOLDIER', 'K', 'SOLDIER',
    'HACKER', 'WILD', 'ARCHITECT', 'CASH', 'BOSS', 'AGENT', 'J', 'WILD',
    'HACKER', 'K', 'K', 'BOSS', 'K', 'Q', 'SOLDIER', 'A',
    'BOSS', 'J',
  ],
  // Reel 5 (54 symbols)
  [
    'Q', 'A', 'EMERALD', 'SOLDIER', 'A', 'BOSS', 'AGENT', 'Q',
    'ARCHITECT', 'CASH', 'BOSS', 'DIAMOND', 'SOLDIER', 'SOLDIER', 'ARCHITECT', 'HACKER',
    'HACKER', 'WILD', 'BOSS', 'K', 'GOLD', 'K', 'BOSS', 'CASH',
    'A', 'WILD', 'J', 'K', 'K', 'DIAMOND', 'A', 'AGENT',
    'A', 'ARCHITECT', 'Q', 'HACKER', 'CASH', 'K', 'EMERALD', 'ARCHITECT',
    'BOSS', 'J', 'Q', 'K', 'Q', 'SOLDIER', 'A', 'GOLD',
    'J', 'SOLDIER', 'CASH', 'AGENT', 'HACKER', 'Q',
  ],
];

// Math version 5, level 3: as level 2.
const fs3h = [
  // Reel 1 (47 symbols)
  [
    'Q', 'CASH', 'J', 'WILD', 'J', 'J', 'A', 'A',
    'Q', 'Q', 'J', 'ARCHITECT', 'SOLDIER', 'Q', 'Q', 'K',
    'CASH', 'Q', 'J', 'K', 'SOLDIER', 'J', 'HACKER', 'A',
    'BOSS', 'K', 'ARCHITECT', 'AGENT', 'Q', 'Q', 'K', 'CASH',
    'J', 'A', 'J', 'J', 'Q', 'Q', 'J', 'K',
    'BOSS', 'K', 'K', 'A', 'A', 'WILD', 'J',
  ],
  // Reel 2 (47 symbols)
  [
    'WILD', 'Q', 'Q', 'J', 'Q', 'A', 'K', 'J',
    'SOLDIER', 'K', 'J', 'A', 'BOSS', 'CASH', 'ARCHITECT', 'HACKER',
    'Q', 'BOSS', 'Q', 'K', 'J', 'J', 'Q', 'K',
    'J', 'ARCHITECT', 'AGENT', 'Q', 'CASH', 'J', 'A', 'Q',
    'Q', 'WILD', 'J', 'J', 'A', 'SOLDIER', 'J', 'A',
    'Q', 'K', 'K', 'CASH', 'K', 'A', 'J',
  ],
  // Reel 3 (47 symbols)
  [
    'A', 'J', 'Q', 'CASH', 'A', 'J', 'K', 'ARCHITECT',
    'Q', 'K', 'Q', 'WILD', 'SOLDIER', 'HACKER', 'Q', 'A',
    'K', 'J', 'CASH', 'Q', 'J', 'J', 'Q', 'Q',
    'ARCHITECT', 'Q', 'J', 'BOSS', 'A', 'J', 'AGENT', 'J',
    'A', 'CASH', 'Q', 'K', 'J', 'J', 'WILD', 'J',
    'K', 'SOLDIER', 'Q', 'K', 'A', 'K', 'BOSS',
  ],
  // Reel 4 (50 symbols)
  [
    'J', 'K', 'A', 'K', 'J', 'BOSS', 'CASH', 'AGENT',
    'J', 'AGENT', 'ARCHITECT', 'ARCHITECT', 'WILD', 'K', 'SOLDIER', 'Q',
    'A', 'Q', 'Q', 'ARCHITECT', 'Q', 'ARCHITECT', 'CASH', 'A',
    'K', 'K', 'K', 'HACKER', 'Q', 'HACKER', 'J', 'SOLDIER',
    'SOLDIER', 'J', 'HACKER', 'BOSS', 'HACKER', 'BOSS', 'CASH', 'A',
    'WILD', 'J', 'Q', 'AGENT', 'BOSS', 'SOLDIER', 'A', 'A',
    'BOSS', 'SOLDIER',
  ],
  // Reel 5 (54 symbols)
  [
    'AGENT', 'ARCHITECT', 'ARCHITECT', 'A', 'CASH', 'K', 'GOLD', 'BOSS',
    'A', 'K', 'A', 'ARCHITECT', 'HACKER', 'J', 'A', 'GOLD',
    'K', 'A', 'CASH', 'BOSS', 'J', 'K', 'AGENT', 'SOLDIER',
    'EMERALD', 'BOSS', 'WILD', 'Q', 'SOLDIER', 'Q', 'Q', 'CASH',
    'BOSS', 'DIAMOND', 'WILD', 'SOLDIER', 'SOLDIER', 'HACKER', 'HACKER', 'ARCHITECT',
    'A', 'SOLDIER', 'EMERALD', 'BOSS', 'AGENT', 'CASH', 'Q', 'K',
    'HACKER', 'Q', 'Q', 'DIAMOND', 'K', 'J',
  ],
];

// Math version 6 (freeze gems, swapped), level 1: as version 5 with the gems a little rarer.
const fs1i = [
  // Reel 1 (50 symbols)
  [
    'A', 'K', 'BOSS', 'K', 'J', 'K', 'K', 'J',
    'J', 'K', 'A', 'K', 'WILD', 'HACKER', 'A', 'K',
    'CASH', 'A', 'K', 'Q', 'K', 'A', 'Q', 'A',
    'WILD', 'K', 'K', 'K', 'K', 'K', 'A', 'A',
    'A', 'ARCHITECT', 'J', 'K', 'A', 'A', 'K', 'A',
    'SOLDIER', 'CASH', 'A', 'AGENT', 'A', 'K', 'K', 'A',
    'WILD', 'A',
  ],
  // Reel 2 (51 symbols)
  [
    'BOSS', 'K', 'J', 'A', 'ARCHITECT', 'K', 'A', 'SOLDIER',
    'A', 'A', 'A', 'Q', 'A', 'K', 'K', 'K',
    'K', 'WILD', 'CASH', 'K', 'J', 'A', 'K', 'K',
    'K', 'A', 'J', 'AGENT', 'WILD', 'K', 'A', 'K',
    'Q', 'J', 'K', 'A', 'K', 'K', 'WILD', 'WILD',
    'A', 'A', 'A', 'CASH', 'HACKER', 'K', 'A', 'K',
    'A', 'A', 'K',
  ],
  // Reel 3 (51 symbols)
  [
    'K', 'A', 'K', 'K', 'K', 'K', 'A', 'A',
    'WILD', 'SOLDIER', 'J', 'HACKER', 'WILD', 'K', 'CASH', 'A',
    'J', 'A', 'WILD', 'ARCHITECT', 'A', 'K', 'K', 'K',
    'Q', 'A', 'J', 'K', 'A', 'K', 'A', 'K',
    'A', 'A', 'K', 'K', 'A', 'WILD', 'A', 'CASH',
    'K', 'A', 'A', 'K', 'BOSS', 'J', 'AGENT', 'K',
    'K', 'Q', 'A',
  ],
  // Reel 4 (47 symbols)
  [
    'A', 'K', 'A', 'CASH', 'A', 'K', 'K', 'K',
    'BOSS', 'K', 'K', 'WILD', 'K', 'SOLDIER', 'A', 'J',
    'A', 'SOLDIER', 'A', 'K', 'A', 'K', 'J', 'K',
    'K', 'BOSS', 'CASH', 'A', 'ARCHITECT', 'A', 'K', 'Q',
    'A', 'A', 'AGENT', 'J', 'A', 'K', 'HACKER', 'K',
    'A', 'K', 'A', 'Q', 'WILD', 'WILD', 'K',
  ],
  // Reel 5 (60 symbols)
  [
    'A', 'A', 'A', 'J', 'K', 'K', 'K', 'A',
    'CASH', 'K', 'A', 'ARCHITECT', 'K', 'GOLD', 'J', 'K',
    'K', 'K', 'K', 'K', 'A', 'K', 'K', 'A',
    'SOLDIER', 'HACKER', 'K', 'Q', 'GOLD', 'WILD', 'A', 'K',
    'WILD', 'K', 'K', 'A', 'K', 'K', 'CASH', 'A',
    'J', 'K', 'WILD', 'DIAMOND', 'Q', 'A', 'BOSS', 'A',
    'K', 'BOSS', 'SOLDIER', 'K', 'AGENT', 'K', 'A', 'K',
    'K', 'K', 'DIAMOND', 'A',
  ],
];

// Math version 6, level 2.
const fs2i = [
  // Reel 1 (47 symbols)
  [
    'Q', 'J', 'SOLDIER', 'A', 'J', 'HACKER', 'CASH', 'WILD',
    'K', 'J', 'K', 'Q', 'A', 'J', 'Q', 'A',
    'Q', 'Q', 'J', 'BOSS', 'Q', 'CASH', 'WILD', 'K',
    'K', 'K', 'Q', 'ARCHITECT', 'K', 'SOLDIER', 'J', 'J',
    'ARCHITECT', 'J', 'Q', 'Q', 'CASH', 'A', 'AGENT', 'A',
    'Q', 'K', 'J', 'J', 'J', 'A', 'BOSS',
  ],
  // Reel 2 (47 symbols)
  [
    'A', 'A', 'WILD', 'K', 'ARCHITECT', 'CASH', 'BOSS', 'K',
    'BOSS', 'K', 'Q', 'K', 'WILD', 'Q', 'A', 'A',
    'Q', 'J', 'J', 'J', 'CASH', 'ARCHITECT', 'Q', 'K',
    'A', 'J', 'J', 'J', 'J', 'Q', 'J', 'K',
    'J', 'AGENT', 'SOLDIER', 'CASH', 'Q', 'J', 'J', 'SOLDIER',
    'Q', 'Q', 'Q', 'Q', 'K', 'A', 'HACKER',
  ],
  // Reel 3 (47 symbols)
  [
    'A', 'CASH', 'SOLDIER', 'Q', 'J', 'Q', 'J', 'AGENT',
    'BOSS', 'WILD', 'Q', 'A', 'K', 'HACKER', 'ARCHITECT', 'A',
    'CASH', 'BOSS', 'A', 'K', 'A', 'A', 'K', 'Q',
    'ARCHITECT', 'Q', 'J', 'J', 'Q', 'J', 'Q', 'CASH',
    'J', 'J', 'WILD', 'SOLDIER', 'K', 'J', 'Q', 'K',
    'Q', 'J', 'Q', 'J', 'J', 'K', 'K',
  ],
  // Reel 4 (50 symbols)
  [
    'J', 'AGENT', 'A', 'CASH', 'ARCHITECT', 'A', 'SOLDIER', 'J',
    'BOSS', 'K', 'HACKER', 'Q', 'SOLDIER', 'BOSS', 'Q', 'Q',
    'Q', 'J', 'HACKER', 'CASH', 'ARCHITECT', 'Q', 'J', 'A',
    'ARCHITECT', 'K', 'A', 'AGENT', 'A', 'SOLDIER', 'K', 'SOLDIER',
    'HACKER', 'WILD', 'ARCHITECT', 'CASH', 'BOSS', 'AGENT', 'J', 'WILD',
    'HACKER', 'K', 'K', 'BOSS', 'K', 'Q', 'SOLDIER', 'A',
    'BOSS', 'J',
  ],
  // Reel 5 (66 symbols)
  [
    'DIAMOND', 'A', 'J', 'K', 'CASH', 'HACKER', 'J', 'J',
    'BOSS', 'HACKER', 'J', 'EMERALD', 'J', 'BOSS', 'BOSS', 'ARCHITECT',
    'Q', 'J', 'BOSS', 'AGENT', 'CASH', 'J', 'DIAMOND', 'A',
    'J', 'HACKER', 'K', 'SOLDIER', 'ARCHITECT', 'A', 'K', 'SOLDIER',
    'HACKER', 'EMERALD', 'Q', 'SOLDIER', 'K', 'CASH', 'A', 'WILD',
    'J', 'Q', 'SOLDIER', 'K', 'GOLD', 'AGENT', 'A', 'WILD',
    'J', 'K', 'Q', 'ARCHITECT', 'A', 'CASH', 'J', 'GOLD',
    'J', 'Q', 'J', 'SOLDIER', 'Q', 'J', 'BOSS', 'AGENT',
    'ARCHITECT', 'J',
  ],
];

// Math version 6, level 3.
const fs3i = [
  // Reel 1 (47 symbols)
  [
    'Q', 'CASH', 'J', 'WILD', 'J', 'J', 'A', 'A',
    'Q', 'Q', 'J', 'ARCHITECT', 'SOLDIER', 'Q', 'Q', 'K',
    'CASH', 'Q', 'J', 'K', 'SOLDIER', 'J', 'HACKER', 'A',
    'BOSS', 'K', 'ARCHITECT', 'AGENT', 'Q', 'Q', 'K', 'CASH',
    'J', 'A', 'J', 'J', 'Q', 'Q', 'J', 'K',
    'BOSS', 'K', 'K', 'A', 'A', 'WILD', 'J',
  ],
  // Reel 2 (47 symbols)
  [
    'WILD', 'Q', 'Q', 'J', 'Q', 'A', 'K', 'J',
    'SOLDIER', 'K', 'J', 'A', 'BOSS', 'CASH', 'ARCHITECT', 'HACKER',
    'Q', 'BOSS', 'Q', 'K', 'J', 'J', 'Q', 'K',
    'J', 'ARCHITECT', 'AGENT', 'Q', 'CASH', 'J', 'A', 'Q',
    'Q', 'WILD', 'J', 'J', 'A', 'SOLDIER', 'J', 'A',
    'Q', 'K', 'K', 'CASH', 'K', 'A', 'J',
  ],
  // Reel 3 (47 symbols)
  [
    'A', 'J', 'Q', 'CASH', 'A', 'J', 'K', 'ARCHITECT',
    'Q', 'K', 'Q', 'WILD', 'SOLDIER', 'HACKER', 'Q', 'A',
    'K', 'J', 'CASH', 'Q', 'J', 'J', 'Q', 'Q',
    'ARCHITECT', 'Q', 'J', 'BOSS', 'A', 'J', 'AGENT', 'J',
    'A', 'CASH', 'Q', 'K', 'J', 'J', 'WILD', 'J',
    'K', 'SOLDIER', 'Q', 'K', 'A', 'K', 'BOSS',
  ],
  // Reel 4 (50 symbols)
  [
    'J', 'K', 'A', 'K', 'J', 'BOSS', 'CASH', 'AGENT',
    'J', 'AGENT', 'ARCHITECT', 'ARCHITECT', 'WILD', 'K', 'SOLDIER', 'Q',
    'A', 'Q', 'Q', 'ARCHITECT', 'Q', 'ARCHITECT', 'CASH', 'A',
    'K', 'K', 'K', 'HACKER', 'Q', 'HACKER', 'J', 'SOLDIER',
    'SOLDIER', 'J', 'HACKER', 'BOSS', 'HACKER', 'BOSS', 'CASH', 'A',
    'WILD', 'J', 'Q', 'AGENT', 'BOSS', 'SOLDIER', 'A', 'A',
    'BOSS', 'SOLDIER',
  ],
  // Reel 5 (66 symbols)
  [
    'A', 'ARCHITECT', 'K', 'BOSS', 'K', 'AGENT', 'A', 'J',
    'GOLD', 'J', 'CASH', 'Q', 'J', 'SOLDIER', 'K', 'SOLDIER',
    'SOLDIER', 'Q', 'J', 'DIAMOND', 'A', 'Q', 'J', 'ARCHITECT',
    'A', 'A', 'CASH', 'WILD', 'J', 'HACKER', 'EMERALD', 'J',
    'J', 'J', 'K', 'J', 'ARCHITECT', 'BOSS', 'AGENT', 'BOSS',
    'K', 'DIAMOND', 'WILD', 'CASH', 'J', 'BOSS', 'Q', 'SOLDIER',
    'SOLDIER', 'Q', 'HACKER', 'ARCHITECT', 'EMERALD', 'K', 'BOSS', 'A',
    'HACKER', 'AGENT', 'Q', 'CASH', 'HACKER', 'J', 'J', 'GOLD',
    'J', 'J',
  ],
];

module.exports = { base, baseRich, fs1, fs2, fs3, fs2b, fs3b, baseG, baseRichG, fs1g, fs2g, fs3g, fs2gb, fs3gb, fs1h, fs2h, fs3h, fs1i, fs2i, fs3i };
