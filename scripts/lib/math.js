'use strict';

// Maths helpers shared by the constraint checker and the reel set builder.
// Everything here reads the live game config, so it measures what the game plays.

const config = require('../../server/game/config');
const engine = require('../../server/game/engine');
const freeSpins = require('../../server/game/freeSpins');
const mathVersions = require('../../server/game/mathVersions');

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
      const here = strip[(stop + row) % strip.length];
      if (Array.isArray(symbol) ? symbol.includes(here) : here === symbol) { hits++; break; }
    }
  }
  return hits / strip.length;
}

// Distribution of the number of scatters in view: result[k] = chance of exactly k.
// Reels are independent and no reel can show two (checked by the tests).
function scatterCountChances(strips) {
  let dist = [1];
  for (const strip of strips) {
    const p = chanceInView(strip, config.SCATTERS);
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
function naturalTriggerChances(baseStrips, least = Math.min(...Object.keys(FREE_SPINS.awards[1]).map(Number))) {
  const dist = scatterCountChances(baseStrips);
  const out = {};
  for (let k = least; k < dist.length; k++) out[k] = dist[k];
  return out;
}

// Features in the base game of a math version (default: the first). Each spin is drawn
// from the scatter-rich reels with a fixed chance, otherwise from the base reels, so
// the gap between features is a plain 1-in-N wait. Exact.
//   chance      chance of a feature per spin; mean = 1 / chance is the average gap
//   rich        share of features that start from the rich reels
//   richSpins   share of paid spins drawn from the rich reels
//   sizes       { scatterCount: share of features }
//   twoScatters chance per spin of one scatter short of a trigger
//   within(n)   share of gaps of n spins or fewer
//   quantile(x) the gap that a share x of gaps do not exceed
function triggerGaps(version = undefined) {
  const game = mathVersions.baseGame(version);
  const q = game.richChance;
  const base = naturalTriggerChances(game.strips, game.need);
  const rich = naturalTriggerChances(game.richStrips, game.need);
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const chance = (1 - q) * total(base) + q * total(rich);
  const sizes = {};
  for (const k of Object.keys(base)) sizes[k] = ((1 - q) * base[k] + q * rich[k]) / chance;
  const short = game.need - 1;
  return {
    chance, mean: 1 / chance, sizes, rich: (q * total(rich)) / chance, richSpins: q,
    twoScatters: short > 0 ? (1 - q) * scatterCountChances(game.strips)[short] + q * scatterCountChances(game.richStrips)[short] : 0,
    within: (n) => 1 - (1 - chance) ** Math.max(0, Math.floor(n)),
    quantile: (x) => Math.ceil(Math.log(1 - x) / Math.log(1 - chance)),
  };
}

// Base game: chance per spin of a feature of each trigger size, { scatterCount: chance },
// over both reel sets. The values add up to 1 / average gap.
function triggerChances(version = undefined) {
  const gaps = triggerGaps(version);
  const out = {};
  for (const [k, share] of Object.entries(gaps.sizes)) out[k] = share / gaps.mean;
  return out;
}

// Exact line return of the base game: the two reel sets weighted by how often each is drawn.
function baseReturn(version = undefined) {
  const game = mathVersions.baseGame(version);
  return (1 - game.richChance) * lineReturn(game.strips).rtp + game.richChance * lineReturn(game.richStrips).rtp;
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
  const triggers = triggerChances();
  const all = Object.values(triggers).reduce((a, b) => a + b, 0);
  let reach = 0;
  for (const [count, chance] of Object.entries(triggers)) {
    reach += (chance / all) * (1 - never[freeSpins.spinsFor(1, Number(count))]);
  }
  return reach;
}

// Plays `spins` paid spins of the base game only: a trigger is counted but its free
// spins are not played. Returns the line win in bets and how often things happened.
function simulateBase(spins, seed = 1, version = undefined) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const game = mathVersions.baseGame(version);
  const least = game.need;
  const out = { spins, win: 0, winSq: 0, hits: 0, triggers: 0, richSpins: 0, fromRich: 0, twoScatters: 0, biggest: 0, gaps: [] };
  let since = 0;
  for (let i = 0; i < spins; i++) {
    // Base reels or scatter-rich reels, as the server draws them.
    since++;
    const rich = rng(1e9) / 1e9 < game.richChance;
    if (rich) out.richSpins++;
    const round = engine.playRound(bet, rng, rich ? game.richStrips : game.strips);
    if (round.scatters.count >= least) {
      out.gaps.push(since);
      since = 0;
      if (rich) out.fromRich++;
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
function simulateFeatures(features, seed = 1, version = undefined) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const triggers = triggerChances(version);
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
  const wins = new Float32Array(features);
  for (let i = 0; i < features; i++) {
    let state = freeSpins.afterBaseSpin(pickSize(), bet, 0, [], rng, version).freeSpins;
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
      lv.wildsLanded += spin.newStickyWilds.length;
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
    wins[i] = win;
    out.win += win;
    out.winSq += win * win;
    if (win > out.biggest) out.biggest = win;
    for (let l = 1; l <= top; l++) out.reached[l]++;
    out.byTop[top].features++;
    out.byTop[top].win += win;
    if (win < 5) out.byTop[top].small++;
  }
  wins.sort();
  // The feature win that a share x of features do not exceed, in bets.
  out.quantile = (x) => wins[Math.min(features - 1, Math.floor(x * features))];
  out.median = out.quantile(0.5);
  out.average = out.win / features;
  out.stderr = Math.sqrt((out.winSq / features - out.average ** 2) / features);
  return out;
}

module.exports = {
  seededRng, expectedInView, chanceInView, scatterCountChances, naturalTriggerChances, triggerGaps, triggerChances, baseReturn,
  lineReturn, spinHitRate, chanceOfLevel2, simulateBase, simulateFeatures,
};
