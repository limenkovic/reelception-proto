'use strict';

const config = require('./config');
const engine = require('./engine');

const { FREE_SPINS, TRIGGER_GUARANTEE, MAX_WIN, WILD, MULTIPLIER, MULTIPLIER_VALUES, PAYLINES } = config;

// Free spins state is null in the base game, otherwise:
//
//   counters     Stack of spins left per level: counters[0] is level 1 and the last
//                entry is the level being played. Moving up a level pushes a new
//                counter and pauses the ones below; when the top counter runs out it
//                is dropped and play continues on the level underneath.
//   multiplier   Persistent multiplier built up on level 2 (0 = none yet).
//   stickyWilds  [reel, row] positions locked as wilds on level 3.
//   totalWin     Feature win so far.
//   bet          Bet that triggered the feature.
//   triggerWin   What the triggering spin paid; it counts towards the win cap.
//   guarantee    Bought features only: levels still to be guaranteed, e.g. [2, 3].
//   deadline     { level: n }: the n-th spin played on the level below `level` is
//                forced to trigger it, if it has not been reached by then.
//   played       { level: spins played on that level so far }.
//
// The multiplier and sticky wilds are kept for the rest of the feature, whichever
// level is played next. Nothing here touches the wallet.

function currentLevel(state) {
  return state ? state.counters.length : 0;
}

// Spins awarded for entering `level` with this many scatters, or 0 if that does not qualify.
function spinsFor(level, scatterCount) {
  const awards = FREE_SPINS.awards[level];
  if (!awards) return 0;
  const most = Math.max(...Object.keys(awards).map(Number));
  return awards[Math.min(scatterCount, most)] || 0;
}

// Base game: the paid spin, counted from the last feature, on which free spins are
// forced if they have not started by themselves.
function drawTriggerLimit(rng = engine.defaultRng) {
  return TRIGGER_GUARANTEE.from + rng(TRIGGER_GUARANTEE.to - TRIGGER_GUARANTEE.from + 1);
}

// What the feature can still pay before the round reaches the win cap.
function roomUnderCap(state) {
  return Math.max(0, MAX_WIN * state.bet - (state.triggerWin || 0) - state.totalWin);
}

// For a guaranteed level: which spin of the level below forces it. It is drawn from
// the first half of that level's spins, so the player cannot tell when it will come.
function drawDeadline(spinsAwarded, rng) {
  return 1 + rng(Math.max(1, Math.floor(spinsAwarded / 2)));
}

// After a base game spin: 3+ scatters start level 1. `triggerWin` is what that spin
// paid. `guarantee` (bought features) lists the levels that must be reached.
function afterBaseSpin(scatterCount, bet, triggerWin = 0, guarantee = [], rng = engine.defaultRng) {
  const awarded = spinsFor(1, scatterCount);
  if (!awarded) return { freeSpins: null, feature: null };
  const state = { counters: [awarded], multiplier: 0, stickyWilds: [], totalWin: 0, bet, triggerWin };
  if (guarantee.length) {
    state.guarantee = guarantee.slice();
    state.played = {};
    state.deadline = guarantee.includes(2) ? { 2: drawDeadline(awarded, rng) } : {};
  }
  return {
    freeSpins: state,
    feature: { type: 'trigger', level: 1, awarded },
  };
}

// Puts enough scatters in view to trigger the level above `level`, on random reels
// among those that carry one and on rows not covered by a sticky wild.
function forceScatters(grid, level, stickyWilds, rng) {
  const need = Math.min(...Object.keys(FREE_SPINS.awards[level + 1]).map(Number));
  const strips = config.stripsFor(level);
  const reels = strips.map((strip, reel) => (strip.includes(config.SCATTER) ? reel : -1)).filter((r) => r >= 0);
  grid.forEach((column) => column.forEach((s, row) => { if (s === config.SCATTER) column[row] = 'J'; }));
  for (let i = 0; i < need && reels.length; i++) {
    const [reel] = reels.splice(rng(reels.length), 1);
    const rows = [0, 1, 2].filter((row) => !stickyWilds.some(([r, w]) => r === reel && w === row));
    const from = rows.length ? rows : [0, 1, 2];
    grid[reel][from[rng(from.length)]] = config.SCATTER;
  }
}

const MULTIPLIER_WEIGHT = MULTIPLIER_VALUES.reduce((sum, [, weight]) => sum + weight, 0);

function drawMultiplier(rng) {
  let pick = rng(MULTIPLIER_WEIGHT);
  for (const [value, weight] of MULTIPLIER_VALUES) {
    if (pick < weight) return value;
    pick -= weight;
  }
  return MULTIPLIER_VALUES[0][0];
}

// Plays one free spin on the current level and returns what happened plus the next
// state. `tweak(grid)` may alter the grid right after the reels stop (cheats).
function playFreeSpin(state, rng = engine.defaultRng, tweak = null) {
  const level = currentLevel(state);
  const rules = FREE_SPINS.rules[level] || {};

  const { grid } = engine.spinReels(rng, config.stripsFor(level));
  if (tweak) tweak(grid);

  // Bought guarantee: this is the spin that has to trigger the next level.
  let played = state.played;
  if (state.guarantee) {
    played = { ...state.played, [level]: (state.played[level] || 0) + 1 };
    if (state.deadline[level + 1] === played[level]) forceScatters(grid, level, state.stickyWilds, rng);
  }

  // Wilds locked earlier cover whatever landed underneath them.
  for (const [reel, row] of state.stickyWilds) grid[reel][row] = WILD;

  // On a sticky level every wild in view is locked from now on.
  let stickyWilds = state.stickyWilds;
  let newStickyWilds = [];
  if (rules.stickyWilds) {
    const locked = new Set(state.stickyWilds.map(([reel, row]) => `${reel},${row}`));
    newStickyWilds = engine.findSymbol(grid, WILD).filter(([reel, row]) => !locked.has(`${reel},${row}`));
    stickyWilds = state.stickyWilds.concat(newStickyWilds);
  }

  const multipliers = engine.findSymbol(grid, MULTIPLIER)
    .map(([reel, row]) => ({ reel, row, value: drawMultiplier(rng) }));
  const fromSymbols = multipliers.reduce((sum, m) => sum + m.value, 0);

  const { wins, totalWin: baseWin } = engine.evaluateGrid(grid, state.bet / PAYLINES.length);

  // Multipliers only count on a winning spin. They are added together, and added to
  // the persistent multiplier, to give the factor for this spin.
  const won = baseWin > 0;
  const applied = won ? Math.max(1, state.multiplier + fromSymbols) : 1;
  let totalWin = baseWin * applied;
  // Win cap: the spin pays only what is left under the cap, and the feature ends.
  const room = roomUnderCap(state);
  const capped = totalWin >= room;
  if (capped) totalWin = room;
  const multiplier = won && rules.persistMultipliers ? state.multiplier + fromSymbols : state.multiplier;

  const scatters = engine.findScatters(grid);
  const outcome = capped
    ? { freeSpins: null, feature: { type: 'end', level, totalWin: state.totalWin + totalWin, capped: true } }
    : afterFreeSpin({ ...state, multiplier, stickyWilds, played }, scatters.count, totalWin);

  // A guaranteed level has been reached (forced or by itself): it needs no more
  // forcing, and the next guaranteed level gets its own deadline.
  const next = outcome.freeSpins;
  if (next && next.guarantee && outcome.feature && outcome.feature.type === 'levelUp') {
    const reached = outcome.feature.level;
    const deadline = { ...next.deadline };
    delete deadline[reached];
    if (next.guarantee.includes(reached + 1) && !(reached + 1 in next.played) && !deadline[reached + 1]) {
      deadline[reached + 1] = (next.played[reached] || 0) + drawDeadline(outcome.feature.awarded, rng);
    }
    next.deadline = deadline;
  }

  return {
    level,
    grid,
    wins, // line payouts before the multiplier
    baseWin,
    totalWin,
    scatters,
    multipliers, // multiplier symbols in view and the value on each
    multiplier: { persistentBefore: state.multiplier, fromSymbols, applied, persistent: multiplier },
    stickyWilds,
    newStickyWilds,
    freeSpins: outcome.freeSpins,
    feature: outcome.feature,
  };
}

// Counter bookkeeping after a free spin: use up one spin of the current level and add
// the win, then apply scatters, then drop any levels that have run out.
function afterFreeSpin(state, scatterCount, win) {
  const counters = state.counters.slice();
  const top = counters.length - 1;
  counters[top] -= 1;
  const next = { ...state, counters, totalWin: state.totalWin + win };
  let feature = null;

  const levelUpSpins = spinsFor(counters.length + 1, scatterCount);
  if (levelUpSpins) {
    counters.push(levelUpSpins);
    feature = { type: 'levelUp', level: counters.length, awarded: levelUpSpins };
  } else {
    // A retrigger adds spins to the current level and to the paused levels below it.
    const rule = FREE_SPINS.retrigger[counters.length];
    if (rule && scatterCount >= rule.scatters) {
      rule.spins.forEach((spins, i) => { counters[i] += spins; });
      // awarded: spins for the current level; added: spins per level, level 1 first.
      feature = { type: 'retrigger', level: counters.length, awarded: rule.spins[top], added: rule.spins.slice() };
    }
  }

  // A finished level hands back to the one below. That one may have nothing left
  // either (the level-up happened on its last spin), so keep dropping.
  const finishedLevel = counters.length;
  while (counters.length && counters[counters.length - 1] <= 0) counters.pop();

  if (counters.length === 0) {
    return { freeSpins: null, feature: { type: 'end', level: finishedLevel, totalWin: next.totalWin } };
  }
  if (counters.length < finishedLevel) {
    feature = { type: 'levelDown', level: counters.length, remaining: counters[counters.length - 1] };
  }
  return { freeSpins: next, feature };
}

module.exports = { currentLevel, spinsFor, drawTriggerLimit, roomUnderCap, forceScatters, afterBaseSpin, afterFreeSpin, drawMultiplier, playFreeSpin };
