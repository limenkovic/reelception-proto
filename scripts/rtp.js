'use strict';

// Exact RTP of the line pays on a single spin of one reel set, before any multiplier
// or sticky wild. Usage: node scripts/rtp.js [base|fs1|fs2|fs3]   (default: base)
// For the whole game including free spins, use scripts/simulate.js. Every payline reads one position per reel and each
// stop is equally likely, so the symbols on a line are independent draws from the
// strip frequencies. Enumerating all symbol combinations gives the exact figure.

const config = require('../server/game/config');
const { evaluateLine } = require('../server/game/engine');

const mode = process.argv[2] || 'base';
if (!config.REEL_SETS[mode]) {
  console.error(`Unknown mode "${mode}". Use one of: ${config.MODES.join(', ')}`);
  process.exit(1);
}

const reelDists = config.REEL_SETS[mode].map((strip) => {
  const dist = {};
  for (const s of strip) dist[s] = (dist[s] || 0) + 1 / strip.length;
  return Object.entries(dist);
});

let rtp = 0;
let hit = 0;
const bySymbol = {};

function walk(reel, symbols, prob) {
  if (reel === reelDists.length) {
    const r = evaluateLine(symbols);
    if (r.multiplier > 0) {
      rtp += prob * r.multiplier;
      hit += prob;
      const key = `${r.symbol} x${r.count}`;
      bySymbol[key] = (bySymbol[key] || 0) + prob * r.multiplier;
    }
    return;
  }
  for (const [symbol, p] of reelDists[reel]) {
    symbols.push(symbol);
    walk(reel + 1, symbols, prob * p);
    symbols.pop();
  }
}

walk(0, [], 1);

console.log(`Reel set: ${mode} (reel lengths ${config.REEL_SETS[mode].map((s) => s.length).join(', ')})`);
console.log(`Line pays RTP per spin: ${(rtp * 100).toFixed(2)}%`);
console.log(`Hit rate per line: ${(hit * 100).toFixed(2)}%`);
console.log('RTP contribution by win:');
for (const [key, value] of Object.entries(bySymbol).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${key.padEnd(12)} ${(value * 100).toFixed(2)}%`);
}
