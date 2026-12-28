'use strict';

// Builds a reel strip from symbol counts, the same way on every run.
//
// Ordinary symbols are shuffled with a seeded generator. Scatters and multiplier
// symbols are then dropped in evenly spaced, each kind at least three positions apart
// (counting the wrap), so a reel can never show two of the same kind at once.

const { seededRng } = require('./math');

const SPACED = ['BONUS', 'CASH'];

function buildStrip(counts, seed) {
  const rng = seededRng(seed);
  const strip = [];
  for (const [symbol, count] of Object.entries(counts)) {
    if (SPACED.includes(symbol)) continue;
    for (let i = 0; i < count; i++) strip.push(symbol);
  }
  for (let i = strip.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  for (const symbol of SPACED) {
    const count = counts[symbol] || 0;
    if (!count) continue;
    const spacing = Math.floor(strip.length / count);
    if (spacing < 2) throw new Error(`Too many ${symbol} for a strip of ${strip.length}`);
    const offset = rng(spacing);
    for (let i = count - 1; i >= 0; i--) strip.splice(offset + i * spacing, 0, symbol);
  }
  return strip;
}

// counts: one object per reel. Seeds differ per reel so the reels do not line up.
function buildSet(reelCounts, seed) {
  return reelCounts.map((counts, reel) => buildStrip(counts, seed + reel * 101));
}

module.exports = { buildStrip, buildSet };
