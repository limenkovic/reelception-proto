'use strict';

// Builds a reel strip from symbol counts, the same way on every run.
//
// Ordinary symbols are shuffled with a seeded generator. Scatters and multiplier
// symbols are then dropped in evenly spaced, each kind at least three positions apart
// (counting the wrap), so a reel can never show two of the same kind at once.

const { seededRng } = require('./math');

const SPACED = ['BONUS', 'CASH'];
// The gem scatters share a reel and may never show two at once, so they are spaced
// together as one group.
const GEMS = ['SILVER', 'GOLD', 'DIAMOND', 'EMERALD'];

// `stack` above 1 keeps each ordinary symbol in runs of that length (the last run of a
// symbol may be shorter): the runs are shuffled, not the single symbols, and scatters
// go between runs.
function buildStrip(counts, seed, stack = 1) {
  const rng = seededRng(seed);
  const runs = [];
  for (const [symbol, count] of Object.entries(counts)) {
    if (SPACED.includes(symbol) || GEMS.includes(symbol)) continue;
    for (let left = count; left > 0; left -= stack) runs.push(new Array(Math.min(stack, left)).fill(symbol));
  }
  for (let i = runs.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [runs[i], runs[j]] = [runs[j], runs[i]];
  }
  // Two runs of one symbol side by side would make a longer stack: move one away.
  for (let i = 1; stack > 1 && i < runs.length; i++) {
    if (runs[i][0] !== runs[i - 1][0]) continue;
    const j = runs.findIndex((run, k) => k > i && run[0] !== runs[i][0] && (k + 1 >= runs.length || runs[k + 1][0] !== runs[i][0]));
    if (j > 0) [runs[i], runs[j]] = [runs[j], runs[i]];
  }
  const strip = runs.flat();
  // Where a scatter may go: anywhere, or only between two runs.
  const edges = new Set();
  let at = 0;
  for (const run of runs) { edges.add(at); at += run.length; }
  const snap = (index) => {
    let i = index;
    while (stack > 1 && i < strip.length && !edges.has(i)) i++;
    return i;
  };
  for (const symbol of SPACED) {
    const count = counts[symbol] || 0;
    if (!count) continue;
    const spacing = Math.floor(strip.length / count);
    if (spacing < 2) throw new Error(`Too many ${symbol} for a strip of ${strip.length}`);
    const offset = rng(spacing);
    for (let i = count - 1; i >= 0; i--) strip.splice(snap(offset + i * spacing), 0, symbol);
    // Later inserts must still land between runs.
    const moved = [...edges].map((edge) => edge + [...Array(count).keys()].filter((i) => snap(offset + i * spacing) <= edge).length);
    edges.clear();
    for (const edge of moved) edges.add(edge);
  }
  const gems = GEMS.flatMap((symbol) => new Array(counts[symbol] || 0).fill(symbol));
  if (gems.length) {
    for (let i = gems.length - 1; i > 0; i--) {
      const j = rng(i + 1);
      [gems[i], gems[j]] = [gems[j], gems[i]];
    }
    const spacing = Math.floor(strip.length / gems.length);
    if (spacing < 2) throw new Error(`Too many gems for a strip of ${strip.length}`);
    const offset = rng(spacing);
    for (let i = gems.length - 1; i >= 0; i--) strip.splice(snap(offset + i * spacing), 0, gems[i]);
  }
  return strip;
}

// counts: one object per reel. Seeds differ per reel so the reels do not line up.
function buildSet(reelCounts, seed, stack = 1) {
  return reelCounts.map((counts, reel) => buildStrip(counts, seed + reel * 101, stack));
}

module.exports = { buildStrip, buildSet };
