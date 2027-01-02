'use strict';

// Writes server/game/reelsets.js from reel sets held in memory, in the same layout as
// the hand-edited file, so tuning scripts can change the strips and save them.

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'server', 'game', 'reelsets.js');

const TITLES = {
  base: 'Base game. No multiplier symbols. Few scatters (SILVER).',
  baseRich: 'Base game, scatter-rich: the base reels with more scatters on reels 1 to 4 (see RICH_REELS in the config).',
  baseStacked: 'Base game, stacked: symbols in stacks of three, for wins on many lines at once.',
  fsBase: 'Free spins, base reels: no scatters, few wilds and multiplier symbols.',
  fsWild: 'Free spins, wild-rich reels: the wilds of the base game, few multiplier symbols.',
  fsMult: 'Free spins, multiplier-rich reels: many multiplier symbols, few wilds.',
  fsStacked: 'Free spins, stacked reels: symbols in stacks of three, few wilds and multiplier symbols.',
};

function formatStrip(strip) {
  const lines = [];
  for (let i = 0; i < strip.length; i += 8) {
    lines.push(`    ${strip.slice(i, i + 8).map((s) => `'${s}'`).join(', ')},`);
  }
  return `  [\n${lines.join('\n')}\n  ],`;
}

// `sets` holds one entry per title above. The comment block at the top of the file is kept.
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
