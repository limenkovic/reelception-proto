'use strict';

// Maths helpers shared by the constraint checker and the reel set builder.
// Everything here reads the live game config, so it measures what the game plays.

const config = require('../../server/game/config');
const engine = require('../../server/game/engine');
const freeSpins = require('../../server/game/freeSpins');

const { ROWS, SCATTER, FREE_SPINS, PAYLINES } = config;

// Small seeded PRNG so that simulations give the same figure on every run.
function seededRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (max) => Math.floor(next() * max);
}

// Expected number of `symbol` in a reel's window.
function expectedInView(strip, symbol) {
  return (ROWS * strip.filter((s) => s === symbol).length) / strip.length;
}

// Chance that a reel shows at least one `symbol` in its window, over all stops.
function chanceInView(strip, symbol) {
  let hits = 0;
  for (let stop = 0; stop < strip.length; stop++) {
    for (let row = 0; row < ROWS; row++) {
      if (strip[(stop + row) % strip.length] === symbol) { hits++; break; }
    }
  }
  return hits / strip.length;
}

// Distribution of the number of scatters in view: result[k] = chance of exactly k.
// Reels are independent and no reel can show two (checked by the tests).
function scatterCountChances(strips) {
  let dist = [1];
  for (const strip of strips) {
    const p = chanceInView(strip, SCATTER);
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((chance, k) => {
      next[k] += chance * (1 - p);
      next[k + 1] += chance * p;
    });
    dist = next;
  }
  return dist;
}

// Base game, from the reels alone: chance per spin of each trigger size,
// { scatterCount: chance }.
function naturalTriggerChances(baseStrips) {
  const dist = scatterCountChances(baseStrips);
  const least = Math.min(...Object.keys(FREE_SPINS.awards[1]).map(Number));
  const out = {};
  for (let k = least; k < dist.length; k++) out[k] = dist[k];
  return out;
}

// Gaps between features in the base game, in paid spins, with the dry spell guarantee
// (config.TRIGGER_GUARANTEE) on top of the reels. Exact.
//   mean      average gap
//   forced    share of features started by the guarantee
//   sizes     { scatterCount: share of features }; a forced one has the least count
//   within(n) share of gaps of n spins or fewer
//   quantile(x) the gap that a share x of gaps do not exceed
function triggerGaps(baseStrips) {
  const natural = naturalTriggerChances(baseStrips);
  const p = Object.values(natural).reduce((a, b) => a + b, 0);
  const { from, to } = config.TRIGGER_GUARANTEE;
  const cdf = [0];
  let alive = 1;
  let mean = 0;
  let forced = 0;
  for (let n = 1; n <= to; n++) {
    const limitNow = n < from ? 0 : 1 / (to - n + 1); // chance the limit is n, given it is at least n
    const byReels = alive * p;
    const byLimit = alive * (1 - p) * limitNow;
    mean += n * (byReels + byLimit);
    forced += byLimit;
    cdf[n] = cdf[n - 1] + byReels + byLimit;
    alive *= (1 - p) * (1 - limitNow);
  }
  const least = Math.min(...Object.keys(natural).map(Number));
  const sizes = {};
  for (const [k, chance] of Object.entries(natural)) sizes[k] = ((1 - forced) * chance) / p;
  sizes[least] += forced;
  return {
    mean, forced, sizes,
    within: (n) => cdf[Math.min(Math.max(Math.floor(n), 0), to)],
    quantile: (x) => cdf.findIndex((v) => v >= x - 1e-12),
  };
}

// Base game: chance per spin of a feature of each trigger size, { scatterCount: chance },
// reels and dry spell guarantee together. The values add up to 1 / average gap.
function triggerChances(baseStrips) {
  const gaps = triggerGaps(baseStrips);
  const out = {};
  for (const [k, share] of Object.entries(gaps.sizes)) out[k] = share / gaps.mean;
  return out;
}

// Exact return of the line pays on one spin, as a fraction of the bet, with nothing
// applied on top. Every payline reads one position per reel and all stops are equally
// likely, so the symbols on a line are independent draws from the strip frequencies.
function lineReturn(strips) {
  const dists = strips.map((strip) => {
    const counts = {};
    for (const s of strip) counts[s] = (counts[s] || 0) + 1;
    return Object.entries(counts).map(([s, n]) => [s, n / strip.length]);
  });
  let total = 0;
  let hit = 0;
  const symbols = [];
  (function walk(reel, prob) {
    if (reel === dists.length) {
      const pay = engine.evaluateLine(symbols).multiplier;
      if (pay > 0) { total += prob * pay; hit += prob; }
      return;
    }
    for (const [s, p] of dists[reel]) {
      symbols[reel] = s;
      walk(reel + 1, prob * p);
    }
  })(0, 1);
  return { rtp: total, lineHit: hit }; // pay is per line bet, and there is one line bet per line
}

// Share of spins on these strips that win on at least one line, with nothing locked
// on the reels. Simulated, since lines on one spin are not independent.
function spinHitRate(strips, spins = 200000, seed = 3) {
  const rng = seededRng(seed);
  let hits = 0;
  for (let i = 0; i < spins; i++) {
    const { grid } = engine.spinReels(rng, strips);
    if (engine.evaluateGrid(grid, 1).totalWin > 0) hits++;
  }
  return hits / spins;
}

// Exact chance that a feature gets from level 1 to level 2. On level 1 a spin with
// enough scatters moves up, one with the retrigger count adds spins, and the level
// ends when its spins run out without either.
function chanceOfLevel2(baseStrips, fs1Strips) {
  const dist = scatterCountChances(fs1Strips);
  const upFrom = Math.min(...Object.keys(FREE_SPINS.awards[2]).map(Number));
  const rule = FREE_SPINS.retrigger[1];
  const up = dist.slice(upFrom).reduce((a, b) => a + b, 0);
  // Chance of never moving up, by spins left, allowing for retriggers along the way.
  const cap = 400;
  const never = new Array(cap + 2).fill(0);
  never[0] = 1;
  const retrig = dist.slice(rule.scatters, upFrom).reduce((a, b) => a + b, 0);
  const plain = 1 - up - retrig;
  const add = rule.spins[0];
  // never[n] = plain * never[n-1] + retrig * never[n-1+add]; solved by iteration.
  for (let pass = 0; pass < 200; pass++) {
    for (let n = 1; n <= cap; n++) {
      never[n] = plain * never[n - 1] + retrig * never[Math.min(n - 1 + add, cap)];
    }
  }
  const triggers = triggerChances(baseStrips);
  const all = Object.values(triggers).reduce((a, b) => a + b, 0);
  let reach = 0;
  for (const [count, chance] of Object.entries(triggers)) {
    reach += (chance / all) * (1 - never[freeSpins.spinsFor(1, Number(count))]);
  }
  return reach;
}

// Plays `spins` paid spins of the base game only: a trigger is counted but its free
// spins are not played. Returns the line win in bets and how often things happened.
function simulateBase(spins, seed = 1) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const least = Math.min(...Object.keys(FREE_SPINS.awards[1]).map(Number));
  const out = { spins, win: 0, winSq: 0, hits: 0, triggers: 0, forced: 0, twoScatters: 0, biggest: 0, gaps: [] };
  let since = 0;
  let limit = freeSpins.drawTriggerLimit(rng);
  for (let i = 0; i < spins; i++) {
    const round = engine.playRound(bet, rng, config.REEL_SETS.base);
    // Dry spell guarantee, as the server applies it.
    since++;
    if (round.scatters.count < least && since >= limit) {
      out.forced++;
      round.scatters.count = least;
    }
    if (round.scatters.count >= least) {
      out.gaps.push(since);
      since = 0;
      limit = freeSpins.drawTriggerLimit(rng);
    }
    const win = round.totalWin / bet;
    out.win += win;
    out.winSq += win * win;
    if (win > 0) out.hits++;
    if (win > out.biggest) out.biggest = win;
    if (round.scatters.count >= least) out.triggers++;
    else if (round.scatters.count === least - 1) out.twoScatters++;
  }
  out.gaps.sort((a, b) => a - b);
  out.average = out.win / spins;
  out.stderr = Math.sqrt((out.winSq / spins - out.average ** 2) / spins);
  return out;
}

// Plays `features` whole features with a seeded generator and reports averages.
// Wins are in bets. The trigger size follows the base game's own distribution.
function simulateFeatures(features, seed = 1) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const triggers = triggerChances(config.REEL_SETS.base);
  const sizes = Object.keys(triggers).map(Number);
  const all = Object.values(triggers).reduce((a, b) => a + b, 0);
  const pickSize = () => {
    let x = (rng(1e9) / 1e9) * all;
    for (const k of sizes) { if (x < triggers[k]) return k; x -= triggers[k]; }
    return sizes[0];
  };
  const levels = [1, 2, 3];
  const out = { features, win: 0, winSq: 0, spins: 0, reached: { 1: 0, 2: 0, 3: 0 }, perLevel: {}, biggest: 0, capped: 0, longest: 0 };
  // Features by size of win, in bets: [from, count].
  out.bands = [0, 1, 5, 10, 20, 50, 100, 500, 1000, 5000].map((from) => [from, 0]);
  for (const l of levels) out.perLevel[l] = { spins: 0, win: 0, cash: 0, wildsLanded: 0, hits: 0 };
  // Features by the highest level they reached: how many, their win, how many paid under 5 bets.
  out.byTop = {};
  for (const l of levels) out.byTop[l] = { features: 0, win: 0, small: 0 };
  for (let i = 0; i < features; i++) {
    let state = freeSpins.afterBaseSpin(pickSize(), bet).freeSpins;
    let top = 1;
    let win = 0;
    let spins = 0;
    while (state) {
      const spin = freeSpins.playFreeSpin(state, rng);
      const lv = out.perLevel[spin.level];
      top = Math.max(top, spin.level);
      lv.spins++;
      lv.win += spin.totalWin / bet;
      lv.cash += spin.multipliers.length;
      if (spin.totalWin > 0) lv.hits++;
      win += spin.totalWin / bet;
      spins++;
      if (spin.feature && spin.feature.capped) out.capped++;
      state = spin.freeSpins;
    }
    out.spins += spins;
    if (spins > out.longest) out.longest = spins;
    for (let b = out.bands.length - 1; b >= 0; b--) {
      if (win >= out.bands[b][0]) { out.bands[b][1]++; break; }
    }
    out.win += win;
    out.winSq += win * win;
    if (win > out.biggest) out.biggest = win;
    for (let l = 1; l <= top; l++) out.reached[l]++;
    out.byTop[top].features++;
    out.byTop[top].win += win;
    if (win < 5) out.byTop[top].small++;
  }
  out.average = out.win / features;
  out.stderr = Math.sqrt((out.winSq / features - out.average ** 2) / features);
  return out;
}

module.exports = {
  seededRng, expectedInView, chanceInView, scatterCountChances, naturalTriggerChances, triggerGaps, triggerChances,
  lineReturn, spinHitRate, chanceOfLevel2, simulateBase, simulateFeatures,
};
