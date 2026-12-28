'use strict';

const config = require('./config');
const engine = require('./engine');

const { FREE_SPINS, WILD, MULTIPLIER, MULTIPLIER_VALUES, PAYLINES } = config;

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

// After a base game spin: 3+ scatters start level 1.
function afterBaseSpin(scatterCount, bet) {
  const awarded = spinsFor(1, scatterCount);
  if (!awarded) return { freeSpins: null, feature: null };
  return {
    freeSpins: { counters: [awarded], multiplier: 0, stickyWilds: [], totalWin: 0, bet },
    feature: { type: 'trigger', level: 1, awarded },
  };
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
  const totalWin = baseWin * applied;
  const multiplier = won && rules.persistMultipliers ? state.multiplier + fromSymbols : state.multiplier;

  const scatters = engine.findScatters(grid);
  const outcome = afterFreeSpin({ ...state, multiplier, stickyWilds }, scatters.count, totalWin);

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
  } else if (scatterCount >= FREE_SPINS.retriggerScatters) {
    // Also covers 3+ scatters on the last level, until that gets its own rule.
    counters[top] += FREE_SPINS.retriggerSpins;
    feature = { type: 'retrigger', level: counters.length, awarded: FREE_SPINS.retriggerSpins };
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

module.exports = { currentLevel, spinsFor, afterBaseSpin, afterFreeSpin, drawMultiplier, playFreeSpin };
