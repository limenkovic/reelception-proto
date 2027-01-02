'use strict';

// Maths helpers shared by the constraint checker and the reel set builder.
// Everything here reads the live game config, so it measures what the game plays.

const config = require('../../server/game/config');
const engine = require('../../server/game/engine');
const freeSpins = require('../../server/game/freeSpins');

const { ROWS, PAYLINES } = config;

// The base game: its reel sets with the chance of each ([{ id, strips, chance }]) and
// the scatters needed to start free spins.
const baseGame = () => ({ sets: config.baseReels(), need: freeSpins.scattersToTrigger() });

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
function naturalTriggerChances(baseStrips, least = freeSpins.scattersToTrigger()) {
  const dist = scatterCountChances(baseStrips);
  const out = {};
  for (let k = least; k < dist.length; k++) out[k] = dist[k];
  return out;
}

// Features in the base game. Each spin is drawn
// from the scatter-rich reels with a fixed chance, otherwise from the base reels, so
// the gap between features is a plain 1-in-N wait. Exact.
//   chance      chance of a feature per spin; mean = 1 / chance is the average gap
//   rich        share of features that start from the rich reels
//   richSpins   share of paid spins drawn from the rich reels
//   sizes       { scatterCount: share of features }
//   twoScatters chance per spin of one scatter short of a trigger
//   within(n)   share of gaps of n spins or fewer
//   quantile(x) the gap that a share x of gaps do not exceed
function triggerGaps() {
  const game = baseGame();
  const total = (o) => Object.values(o).reduce((x, y) => x + y, 0);
  const natural = game.sets.map((set) => naturalTriggerChances(set.strips, game.need));
  const chance = game.sets.reduce((sum, set, i) => sum + set.chance * total(natural[i]), 0);
  const sizes = {};
  for (const k of Object.keys(natural[0])) sizes[k] = game.sets.reduce((sum, set, i) => sum + set.chance * natural[i][k], 0) / chance;
  const short = game.need - 1;
  const richAt = game.sets.findIndex((set) => set.id === 'baseRich');
  return {
    chance, mean: 1 / chance, sizes,
    rich: richAt < 0 ? 0 : (game.sets[richAt].chance * total(natural[richAt])) / chance,
    richSpins: richAt < 0 ? 0 : game.sets[richAt].chance,
    twoScatters: short > 0 ? game.sets.reduce((sum, set) => sum + set.chance * scatterCountChances(set.strips)[short], 0) : 0,
    within: (n) => 1 - (1 - chance) ** Math.max(0, Math.floor(n)),
    quantile: (x) => Math.ceil(Math.log(1 - x) / Math.log(1 - chance)),
  };
}

// Base game: chance per spin of a feature of each trigger size, { scatterCount: chance },
// over both reel sets. The values add up to 1 / average gap.
function triggerChances() {
  const gaps = triggerGaps();
  const out = {};
  for (const [k, share] of Object.entries(gaps.sizes)) out[k] = share / gaps.mean;
  return out;
}

// Exact line return of the base game: the reel sets weighted by how often each is drawn.
function baseReturn() {
  return baseGame().sets.reduce((sum, set) => sum + (set.chance ? set.chance * lineReturn(set.strips).rtp : 0), 0);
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

// Plays `spins` paid spins of the base game only: a trigger is counted but its free
// spins are not played. Returns the line win in bets and how often things happened.
// Buckets for the size of a winning base game spin, in bets: bucket i holds the wins
// above WIN_EDGES[i - 1] (0 for the first) up to and including WIN_EDGES[i]; one more
// bucket at the end holds everything larger.
const WIN_EDGES = [0.2, 0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500];

function simulateBase(spins, seed = 1) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const game = baseGame();
  const least = game.need;
  // bySymbol: symbol -> { 3 | 4 | 5 -> { hits, win } }: line wins by what they paid for (win in bets).
  const out = { spins, win: 0, winSq: 0, hits: 0, triggers: 0, richSpins: 0, fromRich: 0, twoScatters: 0, biggest: 0, gaps: [], triggerAt: [], anticipations: 0, anticipationHits: 0, bySymbol: {}, lineCounts: new Array(PAYLINES.length + 1).fill(0), winBuckets: new Array(WIN_EDGES.length + 1).fill(0) };
  let since = 0;
  for (let i = 0; i < spins; i++) {
    // The reel set, as the server draws it.
    since++;
    const set = config.drawBaseReels(() => rng(1e9) / 1e9);
    const rich = set.id === 'baseRich';
    if (rich) out.richSpins++;
    const round = engine.playRound(bet, rng, set.strips);
    if (round.scatters.count >= least) {
      out.gaps.push(since);
      since = 0;
      if (rich) out.fromRich++;
    }
    const win = round.totalWin / bet;
    out.win += win;
    out.winSq += win * win;
    if (win > 0) {
      out.hits++;
      out.lineCounts[round.wins.length]++; // winning spins by the number of paying lines
      const bucket = WIN_EDGES.findIndex((edge) => win <= edge + 1e-9);
      out.winBuckets[bucket < 0 ? WIN_EDGES.length : bucket]++;
    }
    for (const line of round.wins) {
      const row = out.bySymbol[line.symbol] || (out.bySymbol[line.symbol] = {});
      const cell = row[line.count] || (row[line.count] = { hits: 0, win: 0 });
      cell.hits++;
      cell.win += line.payout / bet;
    }
    if (win > out.biggest) out.biggest = win;
    // Anticipation, as the game shows it: one scatter short of a trigger has landed
    // before the last reel, so the reels still to come are held back.
    if (round.scatters.positions.filter(([reel]) => reel < config.REELS - 1).length >= least - 1) {
      out.anticipations++;
      if (round.scatters.count >= least) out.anticipationHits++;
    }
    if (round.scatters.count >= least) {
      out.triggers++;
      out.triggerAt.push(i); // which spins started a feature, in order
    }
    else if (round.scatters.count === least - 1) out.twoScatters++;
  }
  out.gaps.sort((a, b) => a - b);
  out.average = out.win / spins;
  out.stderr = Math.sqrt((out.winSq / spins - out.average ** 2) / spins);
  return out;
}

// Plays `features` whole features with a seeded generator and reports averages.
// Wins are in bets. The trigger size follows the base game's own distribution.
// Upper ends (inclusive) of the buckets of the multiplier applied to a winning free spin.
const MULT_EDGES = [5, 10, 20, 50, 100, 200, 500];
// Upper ends (inclusive) of the buckets of the number of wilds on the board.
const WILD_EDGES = [1, 2, 3, 4, 6, 9];
// Upper ends (inclusive) of the buckets of the win of one free spin, in bets.
const SPIN_WIN_EDGES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
// Fine bins of a feature win for percentiles: bin 0 is under 0.01 bets, then 200 bins
// for every factor of ten up to 100,000 bets. fineEdge(i) is where bin i starts.
const FINE_BINS = 1402;
const fineBin = (win) => (win < 0.01 ? 0 : Math.min(FINE_BINS - 1, 1 + Math.floor(Math.log10(win / 0.01) * 200)));
const fineEdge = (bin) => (bin <= 0 ? 0 : 0.01 * 10 ** ((bin - 1) / 200));
// Edges of the feature win buckets, in bets.
const FEATURE_EDGES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

function simulateFeatures(features, seed = 1) {
  const rng = seededRng(seed);
  const bet = PAYLINES.length * 10;
  const triggers = triggerChances();
  const sizes = Object.keys(triggers).map(Number);
  const all = Object.values(triggers).reduce((a, b) => a + b, 0);
  const pickSize = () => {
    let x = (rng(1e9) / 1e9) * all;
    for (const k of sizes) { if (x < triggers[k]) return k; x -= triggers[k]; }
    return sizes[0];
  };
  const levels = [1, 2, 3];
  const out = { features, win: 0, winSq: 0, winP4: 0, spins: 0, reached: { 1: 0, 2: 0, 3: 0 }, perLevel: {}, biggest: 0, capped: 0, longest: 0 };
  // Features by size of win, in bets: [from, count].
  out.bands = [0, 1, 5, 10, 20, 50, 100, 500, 1000, 5000].map((from) => [from, 0]);
  for (const l of levels) out.perLevel[l] = { spins: 0, win: 0, cash: 0, wildsLanded: 0, hits: 0 };
  // Features by the highest level they reached: how many, their win, how many paid under 5 bets.
  // Features by the size of the whole win: under 1 bet, 1 to 2, ... (FEATURE_EDGES).
  out.winBuckets = new Array(FEATURE_EDGES.length + 1).fill(0);
  out.winBucketSums = new Array(FEATURE_EDGES.length + 1).fill(0);
  // The same in fine steps (fineBin), for percentiles: features and their win per bin.
  out.fineCounts = new Array(FINE_BINS).fill(0);
  out.fineSums = new Array(FINE_BINS).fill(0);
  // Winning free spins per level, grouped two ways: by the multiplier applied (bucket 0
  // is no multiplier, x1, then up to each of MULT_EDGES, then above the last) and by
  // the win of the spin in bets (up to each of SPIN_WIN_EDGES, then above). Per bucket:
  // the spins, their win in bets, the sums of the three parts of the multiplier - from
  // the symbols of the spin (fresh), the level 2 lock (silver) and the level 3 lock
  // (gold) - and the win split by those parts in proportion (wFresh, wSilver, wGold;
  // the rest of the win had no multiplier).
  const cells = (n) => Array.from({ length: n }, () => ({ spins: 0, win: 0, fresh: 0, silver: 0, gold: 0, wFresh: 0, wSilver: 0, wGold: 0 }));
  out.multBuckets = {};
  out.multWinBuckets = {};
  for (const l of levels) {
    out.multBuckets[l] = cells(MULT_EDGES.length + 2);
    out.multWinBuckets[l] = cells(SPIN_WIN_EDGES.length + 1);
  }
  // The same for the wilds on the board: grouped by their number (bucket 0 is none,
  // then up to each of WILD_EDGES, then above) and by the win of the spin. The parts
  // are the wilds that landed on the spin (fresh), those frozen in the level 2 lock
  // (silver) and those locked on level 3 (gold); the win is split by their numbers.
  out.wildBuckets = {};
  out.wildWinBuckets = {};
  for (const l of levels) {
    out.wildBuckets[l] = cells(WILD_EDGES.length + 2);
    out.wildWinBuckets[l] = cells(SPIN_WIN_EDGES.length + 1);
  }
  // Features by their path through the levels: the levels in the order they were
  // played, each change of level one digit ("12321"): { path: features }.
  out.paths = {};
  out.byTop = {};
  for (const l of levels) out.byTop[l] = { features: 0, win: 0, small: 0 };
  // Features that opened level 2 / level 3 at least once (any) and more than once
  // (many), and how often the level was opened in all (opened).
  out.visits = { 2: { any: 0, many: 0, opened: 0 }, 3: { any: 0, many: 0, opened: 0 } };
  const wins = new Float32Array(features);
  for (let i = 0; i < features; i++) {
    let state = freeSpins.afterBaseSpin(pickSize(), bet, 0).freeSpins;
    let top = 1;
    let win = 0;
    let spins = 0;
    const opened = { 2: 0, 3: 0 };
    let path = '';
    while (state) {
      const heldSilver = state.silver.wilds.length;
      const heldGold = state.gold.wilds.length;
      const spin = freeSpins.playFreeSpin(state, rng);
      const lv = out.perLevel[spin.level];
      top = Math.max(top, spin.level);
      if (path.charCodeAt(path.length - 1) - 48 !== spin.level) path += spin.level;
      lv.spins++;
      lv.win += spin.totalWin / bet;
      lv.cash += spin.multipliers.length;
      lv.wildsLanded += spin.newWilds.length;
      if (spin.totalWin > 0) {
        lv.hits++;
        const m = spin.multiplier;
        const won = spin.totalWin / bet;
        const at = MULT_EDGES.findIndex((edge) => m.applied <= edge);
        const byWin = SPIN_WIN_EDGES.findIndex((edge) => won <= edge);
        for (const cell of [
          out.multBuckets[spin.level][m.applied <= 1 ? 0 : at < 0 ? MULT_EDGES.length + 1 : at + 1],
          out.multWinBuckets[spin.level][byWin < 0 ? SPIN_WIN_EDGES.length : byWin],
        ]) {
          cell.spins++;
          cell.win += won;
          if (m.applied > 1) {
            cell.fresh += m.fromSymbols; cell.silver += m.silverBefore; cell.gold += m.goldBefore;
            cell.wFresh += (won * m.fromSymbols) / m.applied; cell.wSilver += (won * m.silverBefore) / m.applied; cell.wGold += (won * m.goldBefore) / m.applied;
          }
        }
        const wilds = spin.newWilds.length + heldSilver + heldGold;
        const wildAt = WILD_EDGES.findIndex((edge) => wilds <= edge);
        for (const cell of [
          out.wildBuckets[spin.level][wilds === 0 ? 0 : wildAt < 0 ? WILD_EDGES.length + 1 : wildAt + 1],
          out.wildWinBuckets[spin.level][byWin < 0 ? SPIN_WIN_EDGES.length : byWin],
        ]) {
          cell.spins++;
          cell.win += won;
          if (wilds > 0) {
            cell.fresh += spin.newWilds.length; cell.silver += heldSilver; cell.gold += heldGold;
            cell.wFresh += (won * spin.newWilds.length) / wilds; cell.wSilver += (won * heldSilver) / wilds; cell.wGold += (won * heldGold) / wilds;
          }
        }
      }
      if (spin.opened) opened[spin.opened.level]++;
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
    out.fineCounts[fineBin(win)]++;
    out.fineSums[fineBin(win)] += win;
    const bucket = FEATURE_EDGES.findIndex((edge) => win < edge);
    out.winBuckets[bucket < 0 ? FEATURE_EDGES.length : bucket]++;
    out.winBucketSums[bucket < 0 ? FEATURE_EDGES.length : bucket] += win;
    out.win += win;
    out.winSq += win * win;
    out.winP4 += win ** 4; // for the spread of the deviation
    if (win > out.biggest) out.biggest = win;
    for (let l = 1; l <= top; l++) out.reached[l]++;
    for (const l of [2, 3]) {
      out.visits[l].opened += opened[l];
      if (opened[l] >= 1) out.visits[l].any++;
      if (opened[l] >= 2) out.visits[l].many++;
    }
    out.paths[path] = (out.paths[path] || 0) + 1;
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

module.exports = { FEATURE_EDGES, fineEdge, MULT_EDGES, WILD_EDGES, SPIN_WIN_EDGES,
  seededRng, expectedInView, chanceInView, scatterCountChances, naturalTriggerChances, triggerGaps, triggerChances, baseReturn,
  lineReturn, spinHitRate, simulateBase, WIN_EDGES, simulateFeatures,
};
