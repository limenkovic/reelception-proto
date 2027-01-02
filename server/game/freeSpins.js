'use strict';

const config = require('./config');
const engine = require('./engine');

const { FREE_SPINS, MAX_WIN, WILD, MULTIPLIER, MULTIPLIER_VALUES, PAYLINES } = config;

// Free spins rules.
//
// Level 1: wilds and multipliers work for the spin they land on.
// Level 2: every wild that lands is frozen in place and the multiplier persists, for
//   as long as level 2 is open (its own spins and any level 3 played from it). This
//   is the "silver" lock.
// Level 3: plays with everything level 2 holds. New wilds that land are frozen and
//   the multiplier it collects persists for the rest of the feature, back on levels 2
//   and 1 as well. This is the "gold" lock.
//
// Multipliers: on a winning spin the multipliers in view and the persistent ones
// (silver and gold) are added together and multiply the win. A level's persistent
// multiplier grows only by the multipliers of its winning spins.
//
// Moving up: a diamond R on reel 5 of level 1 opens level 2, an emerald R on reel 5 of
// level 2 opens level 3 - but only if the spin landed at least one multiplier or new
// wild (frozen wilds do not count).
// The move itself transfers the board to the silver lock: its wilds are frozen and its
// multipliers are collected, win or no win. (On level 2 the wilds are frozen already.)
//
// State (null in the base game):
//   counters    spins left per level; the last entry is the level being played
//   silver      { multiplier, wilds: [[reel, row]] } held while level 2 is open
//   gold        { multiplier, wilds } held to the end of the feature
//   totalWin    feature win so far
//   bet         bet that triggered the feature
//   triggerWin  what the triggering spin paid; it counts towards the win cap
// Nothing here touches the wallet.

function currentLevel(state) {
  return state ? state.counters.length : 0;
}

// Spins on level 1 for this many scatters in the base game, or 0 if too few.
function spinsFor(scatterCount) {
  const most = Math.max(...Object.keys(FREE_SPINS.awards).map(Number));
  return FREE_SPINS.awards[Math.min(scatterCount, most)] || 0;
}

const scattersToTrigger = () => Math.min(...Object.keys(FREE_SPINS.awards).map(Number));

// The spin that starts a bought feature: drawn from the scatter-rich base reels until
// it shows exactly `scatters` scatters (or, without a number, any trigger).
function triggerRound(bet, rng = engine.defaultRng, scatters = undefined) {
  const need = scattersToTrigger();
  for (;;) {
    const round = engine.playRound(bet, rng, config.REEL_SETS.baseRich);
    if (scatters ? round.scatters.count === scatters : round.scatters.count >= need) return round;
  }
}

// What the feature can still pay before the round reaches the win cap.
function roomUnderCap(state) {
  return Math.max(0, MAX_WIN * state.bet - (state.triggerWin || 0) - state.totalWin);
}

// After a base game spin: enough scatters start level 1. `triggerWin` is what that
// spin paid.
function afterBaseSpin(scatterCount, bet, triggerWin = 0) {
  const awarded = spinsFor(scatterCount);
  if (!awarded) return { freeSpins: null, feature: null };
  return {
    freeSpins: { counters: [awarded], silver: { multiplier: 0, wilds: [] }, gold: { multiplier: 0, wilds: [] }, totalWin: 0, bet, triggerWin },
    feature: { type: 'trigger', level: 1, awarded },
  };
}

function drawMultiplier(rng, level) {
  const values = MULTIPLIER_VALUES[level];
  let pick = rng(values.reduce((sum, [, weight]) => sum + weight, 0));
  for (const [value, weight] of values) {
    if (pick < weight) return value;
    pick -= weight;
  }
  return values[0][0];
}

// Plays one free spin on the current level and returns what happened plus the next
// state. `tweak(grid)` may alter the grid right after the reels stop (cheats).
function playFreeSpin(state, rng = engine.defaultRng, tweak = null) {
  const level = currentLevel(state);
  // The reel set is drawn by its weight on this level.
  const reelSet = config.drawFsReels(level, () => rng(1e9) / 1e9);
  const { grid } = engine.spinReels(rng, reelSet.strips);
  // The R lands by chance (set per reel set and level), on reel 5, clear of frozen
  // wilds: the R that opens the next level, or on level 3 the one that adds a spin.
  const respin = FREE_SPINS.respin.level === level ? FREE_SPINS.respin : null;
  const rSymbol = FREE_SPINS.opens[level] || (respin && respin.symbol);
  if (rSymbol && rng(1e9) / 1e9 < reelSet.rChance) {
    const last = grid.length - 1;
    const free = grid[last].map((_, row) => row).filter((row) => ![...state.silver.wilds, ...state.gold.wilds].some(([r, w]) => r === last && w === row));
    if (free.length) grid[last][free[rng(free.length)]] = rSymbol;
  }
  if (tweak) tweak(grid);

  // Frozen wilds cover whatever landed underneath them.
  const frozen = [...state.silver.wilds, ...state.gold.wilds];
  for (const [reel, row] of frozen) grid[reel][row] = WILD;
  const held = new Set(frozen.map(([reel, row]) => `${reel},${row}`));
  const newWilds = engine.findSymbol(grid, WILD).filter(([reel, row]) => !held.has(`${reel},${row}`));

  const multipliers = engine.findSymbol(grid, MULTIPLIER).map(([reel, row]) => ({ reel, row, value: drawMultiplier(rng, level) }));
  const fromSymbols = multipliers.reduce((sum, m) => sum + m.value, 0);

  const { wins, totalWin: baseWin } = engine.evaluateGrid(grid, state.bet / PAYLINES.length);
  const won = baseWin > 0;
  const persistent = state.silver.multiplier + state.gold.multiplier;
  const applied = won ? Math.max(1, persistent + fromSymbols) : 1;
  let totalWin = baseWin * applied;
  // Win cap: the spin pays only what is left under the cap, and the feature ends.
  const room = roomUnderCap(state);
  const capped = totalWin >= room;
  if (capped) totalWin = room;

  // What the level keeps from this spin.
  const silver = { multiplier: state.silver.multiplier, wilds: state.silver.wilds.slice() };
  const gold = { multiplier: state.gold.multiplier, wilds: state.gold.wilds.slice() };
  const lock = level === 2 ? silver : level === 3 ? gold : null;
  let collected = 0; // multiplier taken into a lock on this spin
  if (lock) {
    lock.wilds.push(...newWilds);
    if (won) { lock.multiplier += fromSymbols; collected = fromSymbols; }
  }

  // The R that opens the next level counts only when a multiplier or a new wild (one
  // that is not frozen already) landed on this spin.
  const scatters = engine.findScatters(grid);
  const opener = FREE_SPINS.opens[level];
  const hasFeature = newWilds.length > 0 || multipliers.length > 0;
  let opened = null;
  if (opener && scatters.symbols.includes(opener) && hasFeature) {
    // The board goes into the silver lock: wilds frozen, multipliers collected.
    const carriedWilds = level === 1 ? newWilds : [];
    const carriedMultiplier = collected ? 0 : fromSymbols;
    silver.wilds.push(...carriedWilds);
    silver.multiplier += carriedMultiplier;
    opened = { symbol: opener, level: level + 1, spins: FREE_SPINS.levelSpins[level + 1], wilds: carriedWilds.length, multiplier: carriedMultiplier };
  }

  const counters = state.counters.slice();
  counters[counters.length - 1] -= 1;
  // Level 3: the R adds spins to the level.
  const respins = respin && scatters.symbols.includes(respin.symbol) && hasFeature ? respin.spins : 0;
  counters[counters.length - 1] += respins;
  let feature = null;
  if (opened) {
    counters.push(opened.spins);
    feature = { type: 'levelUp', level: counters.length, awarded: opened.spins };
  }
  // A finished level hands back to the one below. That one may have nothing left
  // either (the level above opened on its last spin), so keep dropping.
  const finished = counters.length;
  while (counters.length && counters[counters.length - 1] <= 0) counters.pop();
  // The silver lock goes when level 2 is over; the gold lock stays.
  if (counters.length < 2) { silver.multiplier = 0; silver.wilds = []; }

  const total = state.totalWin + totalWin;
  let next = { ...state, counters, silver, gold, totalWin: total };
  if (capped || counters.length === 0) {
    next = null;
    feature = { type: 'end', level: capped ? level : finished, totalWin: total, ...(capped ? { capped: true } : {}) };
  } else if (counters.length < finished) {
    feature = { type: 'levelDown', level: counters.length, remaining: counters[counters.length - 1] };
  }

  return {
    level,
    grid,
    wins, // line payouts before the multiplier
    baseWin,
    totalWin,
    scatters,
    multipliers, // multiplier symbols in view and the value on each
    multiplier: { fromSymbols, applied, silverBefore: state.silver.multiplier, goldBefore: state.gold.multiplier },
    newWilds, // wilds that landed on this spin, [reel, row]
    locked: lock ? (level === 2 ? 'silver' : 'gold') : (opened ? 'silver' : null), // the lock the new wilds went into
    opened, // the R that opened the next level and what it carried, or null
    respins, // spins the R added to level 3 on this spin
    // Where this spin's multiplier symbols went: 'silver' | 'gold', or null if they were
    // not collected. Only multipliers that land on level 3 ever reach the gold lock.
    collected: collected ? (level === 2 ? 'silver' : 'gold') : (opened && opened.multiplier ? 'silver' : null),
    freeSpins: next,
    feature,
  };
}

module.exports = { currentLevel, spinsFor, scattersToTrigger, triggerRound, roomUnderCap, afterBaseSpin, drawMultiplier, playFreeSpin };
