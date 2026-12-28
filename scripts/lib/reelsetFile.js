'use strict';

// Writes server/game/reelsets.js from reel sets held in memory, in the same layout as
// the hand-edited file, so tuning scripts can change the strips and save them.

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'server', 'game', 'reelsets.js');

const TITLES = {
  base: 'Base game. No multiplier symbols.',
  fs1: 'Free spins level 1. Scatters (BONUS) on every reel.',
  fs2: 'Free spins level 2. Scatters (BONUS) only on reels 1, 3 and 5.',
  fs3: 'Free spins level 3. Scatters (BONUS) only on reel 3.',
};

function formatStrip(strip) {
  const lines = [];
  for (let i = 0; i < strip.length; i += 8) {
    lines.push(`    ${strip.slice(i, i + 8).map((s) => `'${s}'`).join(', ')},`);
  }
  return `  [\n${lines.join('\n')}\n  ],`;
}

// `sets` is { base, fs1, fs2, fs3 }. The comment block at the top of the file is kept.
function writeReelSets(sets) {
  const current = fs.readFileSync(FILE, 'utf8');
  let out = current.slice(0, current.indexOf('// Base game.'));
  for (const mode of Object.keys(TITLES)) {
    const reels = sets[mode].map((strip, i) => `  // Reel ${i + 1} (${strip.length} symbols)\n${formatStrip(strip)}`);
    out += `// ${TITLES[mode]}\nconst ${mode} = [\n${reels.join('\n')}\n];\n\n`;
  }
  out += 'module.exports = { base, fs1, fs2, fs3 };\n';
  fs.writeFileSync(FILE, out);
}

module.exports = { writeReelSets };
