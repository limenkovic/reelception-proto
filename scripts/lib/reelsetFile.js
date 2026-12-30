'use strict';

// Writes server/game/reelsets.js from reel sets held in memory, in the same layout as
// the hand-edited file, so tuning scripts can change the strips and save them.

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'server', 'game', 'reelsets.js');

const TITLES = {
  base: 'Base game. No multiplier symbols.',
  baseRich: 'Base game, scatter-rich: drawn instead of the base reels now and then (config.RICH_REELS).',
  fs1: 'Free spins level 1. Scatters (BONUS) on every reel.',
  fs2: 'Free spins level 2. Scatters (BONUS) only on reels 1, 3 and 5.',
  fs3: 'Free spins level 3. Scatters (BONUS) only on reel 3.',
  fs2b: 'Math version 2, free spins level 2 (sticky wilds). Scatters on reels 1, 3 and 5.',
  fs3b: 'Math version 2, free spins level 3 (persistent multiplier). Scatters only on reel 3.',
  baseG: 'Gem versions (3 and 4), base game: as the base reels, with silver as the scatter.',
  baseRichG: 'Gem versions, base game, scatter-rich, with silver as the scatter.',
  fs1g: 'Gem versions, level 1: gold and diamond on reel 5.',
  fs2g: 'Math version 3, level 2 (persistent multiplier): gold, diamond and emerald on reel 5.',
  fs3g: 'Math version 3, level 3 (sticky wilds): gold, diamond and emerald on reel 5.',
  fs2gb: 'Math version 4, level 2 (sticky wilds): gold, diamond and emerald on reel 5.',
  fs3gb: 'Math version 4, level 3 (persistent multiplier): gold, diamond and emerald on reel 5.',
  fs1h: 'Math version 5 (freeze gems), level 1: wilds and multipliers on every reel; gold and diamond on reel 5.',
  fs2h: 'Math version 5, level 2: wilds and multipliers on every reel; gold, diamond and emerald on reel 5.',
  fs3h: 'Math version 5, level 3: as level 2.',
  fs1i: 'Math version 6 (freeze gems, swapped), level 1: as version 5 with the gems a little rarer.',
  fs2i: 'Math version 6, level 2.',
  fs3i: 'Math version 6, level 3.',
  fs1j: 'Math version 7 (automatic freeze), level 1: gold and emerald on reel 5.',
  fs2j: 'Math version 7, level 2: gold and emerald on reel 5.',
  fs3j: 'Math version 7, level 3: gold on reel 5.',
  fs1k: 'Math version 8 (automatic freeze, swapped), level 1: gold and emerald on reel 5.',
  fs2k: 'Math version 8, level 2: gold and emerald on reel 5.',
  fs3k: 'Math version 8, level 3: gold on reel 5.',
  fs1l: 'Math version 9, level 1: wilds and multipliers; emerald on reel 5.',
  fs2l: 'Math version 9, level 2: wilds and multipliers; emerald on reel 5.',
  fs3l: 'Math version 9, level 3: wilds and multipliers; no gem.',
};

function formatStrip(strip) {
  const lines = [];
  for (let i = 0; i < strip.length; i += 8) {
    lines.push(`    ${strip.slice(i, i + 8).map((s) => `'${s}'`).join(', ')},`);
  }
  return `  [\n${lines.join('\n')}\n  ],`;
}

// `sets` is { base, baseRich, fs1, fs2, fs3 }. The comment block at the top of the file is kept.
function writeReelSets(sets) {
  const current = fs.readFileSync(FILE, 'utf8');
  let out = current.slice(0, current.indexOf('// Base game.'));
  for (const mode of Object.keys(TITLES)) {
    const reels = sets[mode].map((strip, i) => `  // Reel ${i + 1} (${strip.length} symbols)\n${formatStrip(strip)}`);
    out += `// ${TITLES[mode]}\nconst ${mode} = [\n${reels.join('\n')}\n];\n\n`;
  }
  out += `module.exports = { ${Object.keys(TITLES).join(', ')} };\n`;
  fs.writeFileSync(FILE, out);
}

module.exports = { writeReelSets };
