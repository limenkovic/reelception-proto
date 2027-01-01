'use strict';

const config = require('./config');
const engine = require('./engine');
const mathVersions = require('./mathVersions');

const { FREE_SPINS, MAX_WIN, WILD, MULTIPLIER, MULTIPLIER_VALUES, PAYLINES } = config;

// Free spins state is null in the base game, otherwise (plus, in some versions, `frozen`:
// what each level froze, and `lockedCash`: multiplier symbols locked in place):
//
//   counters     Stack of spins left per level: counters[0] is level 1 and the last
//                entry is the level being played. Moving up a level pushes a new
//                counter and pauses the ones below; when the top counter runs out it
//                is dropped and play continues on the level underneath.
//   math         Math version the feature is played on (mathVersions.js); none = the first.
//   multiplier   Persistent multiplier built up on the multiplier level (0 = none yet).
//   stickyWilds  [reel, row] positions locked as wilds on the sticky wild level.
//   totalWin     Feature win so far.
//   bet          Bet that triggered the feature.
//   triggerWin   What the triggering spin paid; it counts towards the win cap.
//   guarantee    Bought features only: levels still to be guaranteed, e.g. [2, 3].
//   span         { level: n }: `level` is guaranteed and not reached yet; n is the
//                number of spins the level below was awarded when it was entered.
//   played       { level: spins played on that level so far }.
//
// The multiplier and sticky wilds are kept for the rest of the feature, whichever
// level is played next (freeze versions: until the level that froze them ends). Nothing here touches the wallet.

function currentLevel(state) {
  return state ? state.counters.length : 0;
}

// Spins awarded for entering `level` with this many scatters, or 0 if that does not qualify.
function spinsFor(level, scatterCount, math = undefined) {
  const awards = mathVersions.freeSpinsConfig(math).awards[level];
  if (!awards) return 0;
  const most = Math.max(...Object.keys(awards).map(Number));
  return awards[Math.min(scatterCount, most)] || 0;
}

// The spin that starts a bought feature: drawn from the scatter-rich base reels until
// it shows a trigger, so a bought feature starts with 3, 4 or 5 scatters in the same
// proportions as one won on those reels.
// With `scatters` (an option that buys a number of scatters) the spin shows exactly
// that many.
function triggerRound(bet, rng = engine.defaultRng, math = undefined, scatters = undefined) {
  const base = mathVersions.baseGame(math);
  for (;;) {
    const round = engine.playRound(bet, rng, base.richStrips);
    if (scatters ? round.scatters.count === scatters : round.scatters.count >= base.need) return round;
  }
}

// What the feature can still pay before the round reaches the win cap.
function roomUnderCap(state) {
  return Math.max(0, MAX_WIN * state.bet - (state.triggerWin || 0) - state.totalWin);
}

// For a guaranteed level: the chance that spin number `played` of the level below is
// made to trigger it, when it does not by itself. It rises in a straight line from 0
// on the first spin to 1 on the last of the `span` spins the level was awarded; the
// level's very last spin is always forced, whatever its number.
function guaranteeBoost(played, span, isLastSpin) {
  if (isLastSpin || span <= 1) return 1;
  return Math.min(1, (played - 1) / (span - 1));
}

// After a base game spin: 3+ scatters start level 1. `triggerWin` is what that spin
// paid. `guarantee` (bought features) lists the levels that must be reached.
function afterBaseSpin(scatterCount, bet, triggerWin = 0, guarantee = [], rng = engine.defaultRng, math = undefined) {
  const awarded = spinsFor(1, scatterCount, math);
  if (!awarded) return { freeSpins: null, feature: null };
  const state = { counters: [awarded], multiplier: 0, stickyWilds: [], totalWin: 0, bet, triggerWin };
  if (math !== undefined) state.math = math;
  if (guarantee.length) {
    state.guarantee = guarantee.slice();
    state.played = {};
    state.span = guarantee.includes(2) ? { 2: awarded } : {};
  }
  return {
    freeSpins: state,
    feature: { type: 'trigger', level: 1, awarded },
  };
}

// Puts enough scatters in view to trigger the level above `level`, on random reels
// among those that carry one and on rows not covered by a sticky wild.
function forceScatters(grid, level, stickyWilds, rng, math) {
  const gems = mathVersions.gemsFor(math, level);
  // What has to land: the scatter count that moves up a level, or the one gem that does.
  const symbol = gems
    ? Object.keys(gems.symbols).find((gem) => gems.symbols[gem].level === level + 1)
    : config.SCATTER;
  const need = gems ? 1 : Math.min(...Object.keys(FREE_SPINS.awards[level + 1]).map(Number));
  const strips = mathVersions.stripsFor(math, level);
  const reels = strips.map((strip, reel) => (strip.includes(symbol) ? reel : -1)).filter((r) => r >= 0);
  grid.forEach((column) => column.forEach((s, row) => { if (config.SCATTERS.includes(s)) column[row] = 'J'; }));
  const placed = [];
  for (let i = 0; i < need && reels.length; i++) {
    const [reel] = reels.splice(rng(reels.length), 1);
    const rows = [0, 1, 2].filter((row) => !stickyWilds.some(([r, w]) => r === reel && w === row));
    const from = rows.length ? rows : [0, 1, 2];
    const row = from[rng(from.length)];
    grid[reel][row] = symbol;
    placed.push([reel, row, symbol]);
  }
  return placed; // [reel, row, symbol] of the scatters put on the grid
}

// Draws the value on a multiplier symbol from [value, weight] pairs: the usual table,
// or the level's own (rules.multiplierValues).
function drawMultiplier(rng, values = MULTIPLIER_VALUES) {
  let pick = rng(values.reduce((sum, [, weight]) => sum + weight, 0));
  for (const [value, weight] of values) {
    if (pick < weight) return value;
    pick -= weight;
  }
  return values[0][0];
}

// Level 3: each reel may land one wild. Its chance is the reel's wildChance, less
// wildChanceStep for every sticky wild already on that reel. The wild takes a row that
// holds neither a sticky wild nor a scatter.
function landWilds(grid, rules, stickyWilds, rng) {
  for (let reel = 0; reel < grid.length; reel++) {
    const locked = stickyWilds.filter(([r]) => r === reel).map(([, row]) => row);
    const chance = rules.wildChance[reel] - rules.wildChanceStep * locked.length;
    if (!(rng(100) < chance)) continue;
    const rows = grid[reel].map((_, row) => row)
      .filter((row) => !locked.includes(row) && !config.SCATTERS.includes(grid[reel][row]));
    if (rows.length) grid[reel][rows[rng(rows.length)]] = WILD;
  }
}

// Freeze versions: how much there is to freeze on this board - multiplier symbols, or
// wilds that are not sticky yet.
function freezable(grid, what, stickyWilds) {
  const cash = what === 'wilds' ? 0 : engine.findSymbol(grid, MULTIPLIER).length;
  if (what === 'multipliers') return cash;
  return cash + engine.findSymbol(grid, WILD).filter(([reel, row]) => !stickyWilds.some(([r, w]) => r === reel && w === row)).length;
}

// Gem versions: { symbol, level, spins } for the gem in view that counts on the level
// played, or null.
function gemAward(math, level, scatterSymbols) {
  const gems = mathVersions.gemsFor(math, level);
  if (!gems || gems.custom) return null; // the custom version works its gem out itself
  if (gems.freeze) {
    const symbol = scatterSymbols.find((s) => gems.symbols[s]);
    if (!symbol) return null;
    const gem = gems.symbols[symbol];
    // Gold: spins for the level played. The others: spins only when they open their level.
    if (!gem.level) return { symbol, level, spins: gem.spins };
    const spins = gem.level === level + 1 ? gem.spins : (gem.level === level ? gem.again || 0 : 0);
    return { symbol, level: gem.level, spins, freeze: gems.freeze[gem.level] };
  }
  const symbol = scatterSymbols.find((s) => gems.symbols[s] && gems.symbols[s].level <= level + 1);
  return symbol ? { symbol, ...gems.symbols[symbol] } : null;
}

// Plays one free spin on the current level and returns what happened plus the next
// state. `tweak(grid)` may alter the grid right after the reels stop (cheats).
function playFreeSpin(state, rng = engine.defaultRng, tweak = null) {
  const level = currentLevel(state);
  const rules = mathVersions.rulesFor(state.math, level);

  const { grid } = engine.spinReels(rng, mathVersions.stripsFor(state.math, level));
  if (rules.wildChance) landWilds(grid, rules, state.stickyWilds, rng);
  if (tweak) tweak(grid);

  // Bought guarantee: a spin that does not reach the guaranteed next level by itself
  // may be made to, with a chance that grows spin by spin (guaranteeBoost).
  let played = state.played;
  let forced = [];
  if (state.guarantee) {
    played = { ...state.played, [level]: (state.played[level] || 0) + 1 };
    const span = state.span[level + 1];
    if (span) {
      const covered = (reel, row) => state.stickyWilds.some(([r, w]) => r === reel && w === row);
      const gems = mathVersions.gemsFor(state.math, level);
      // Scatters in view that count towards the next level (a sticky wild hides one).
      const found = engine.findScatters(grid);
      const what = gems && gems.freeze && gems.freeze[level + 1];
      const live = grid.map((column, reel) => column.map((s, row) => (covered(reel, row) ? WILD : s)));
      const active = !what || freezable(live, what, state.stickyWilds) > 0;
      const natural = !active ? 0 : found.positions.filter(([reel, row], i) => !covered(reel, row)
        && (!gems || (gems.symbols[found.symbols[i]] || {}).level === level + 1)).length;
      const need = gems ? 1 : Math.min(...Object.keys(FREE_SPINS.awards[level + 1]).map(Number));
      const boost = guaranteeBoost(played[level], span, state.counters[state.counters.length - 1] === 1);
      if (natural < need && boost > 0 && (boost >= 1 || rng(1e6) / 1e6 < boost)) {
        forced = forceScatters(grid, level, state.stickyWilds, rng, state.math);
        // Freeze versions: the forced gem needs something to freeze, or it does nothing.
        if (!active) {
          const symbol = what === 'multipliers' ? MULTIPLIER : WILD;
          const cells = [];
          for (let reel = 0; reel < grid.length - 1; reel++) {
            for (let row = 0; row < grid[reel].length; row++) if (!covered(reel, row)) cells.push([reel, row]);
          }
          if (cells.length) {
            const [reel, row] = cells[rng(cells.length)];
            grid[reel][row] = symbol;
            forced.push([reel, row, symbol]);
          }
        }
      }
    }
  }

  // Wilds locked earlier cover whatever landed underneath them - except a scatter the
  // guarantee had to put on a reel that is all sticky wilds.
  for (const [reel, row] of state.stickyWilds) grid[reel][row] = WILD;
  for (const [reel, row, symbol] of forced) grid[reel][row] = symbol;
  // Multiplier symbols locked for good (staged versions) hold their cell.
  const lockedBefore = state.lockedCash || [];
  for (const [reel, row] of lockedBefore) grid[reel][row] = MULTIPLIER;
  const lockedValue = (reel, row) => (lockedBefore.find(([r, w]) => r === reel && w === row) || [])[2];

  // On a sticky level every wild in view is locked from now on.
  let stickyWilds = state.stickyWilds;
  let newStickyWilds = [];
  let frozen = state.frozen;
  if (rules.stickyWilds) {
    const locked = new Set(state.stickyWilds.map(([reel, row]) => `${reel},${row}`));
    newStickyWilds = engine.findSymbol(grid, WILD).filter(([reel, row]) => !locked.has(`${reel},${row}`));
    stickyWilds = state.stickyWilds.concat(newStickyWilds);
  }

  const multipliers = engine.findSymbol(grid, MULTIPLIER)
    .map(([reel, row]) => ({ reel, row, value: lockedValue(reel, row) || drawMultiplier(rng, rules.multiplierValues), ...(lockedValue(reel, row) ? { locked: true } : {}) }));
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
  let multiplier = won && rules.persistMultipliers ? state.multiplier + fromSymbols : state.multiplier;

  const scatters = engine.findScatters(grid);
  // Freeze versions: a gem freezes its level's feature from this board, for the spins
  // that follow: multipliers into the persistent multiplier, wilds as sticky, or both.
  let gem = gemAward(state.math, level, scatters.symbols);
  let counting = scatters.symbols; // gems that act; one with nothing to freeze does not
  const rule = mathVersions.gemsFor(state.math);
  // Some versions collect a multiplier only from a winning spin. A gem that a bought
  // guarantee is waiting for freezes it regardless.
  const awaited = Boolean(state.span && state.span[level + 1]);
  const collectable = rule && rule.multipliersNeedWin && !won ? 0 : fromSymbols;
  // Staged versions. Level 2: every wild that lands sticks and the multipliers of a
  // winning spin are collected, both for as long as level 2 is open. Level 3: wilds
  // and multiplier symbols that land are locked in place for the rest of the feature
  // (a locked multiplier symbol keeps its cell and its value, and counts on every
  // winning spin from then on).
  let lockedCash = state.lockedCash;
  if (rule && rule.staged && level >= 2) {
    const held = new Set(stickyWilds.map(([reel, row]) => `${reel},${row}`));
    const fresh = engine.findSymbol(grid, WILD).filter(([reel, row]) => !held.has(`${reel},${row}`));
    newStickyWilds = fresh;
    stickyWilds = stickyWilds.concat(fresh);
    if (level === 2) {
      const collected = won ? multipliers.filter((m) => !m.locked).reduce((sum, m) => sum + m.value, 0) : 0;
      multiplier += collected;
      const mine = (frozen || {})[2] || { multiplier: 0, wilds: [] };
      frozen = { ...(frozen || {}), 2: { multiplier: mine.multiplier + collected, wilds: mine.wilds.concat(fresh) } };
    } else {
      lockedCash = lockedBefore.concat(multipliers.filter((m) => !m.locked).map((m) => [m.reel, m.row, m.value]));
    }
  }
  // Custom version: the level's own features, then the gem, as chosen (mechanics.js).
  let action = null;
  if (rule && rule.custom) {
    const m = rule.custom;
    const record = (lv, value, wilds) => {
      const mine = (frozen || {})[lv] || { multiplier: 0, wilds: [] };
      frozen = { ...(frozen || {}), [lv]: { multiplier: mine.multiplier + value, wilds: mine.wilds.concat(wilds) } };
    };
    const freshWilds = () => {
      const held = new Set(stickyWilds.map(([reel, row]) => `${reel},${row}`));
      return engine.findSymbol(grid, WILD).filter(([reel, row]) => !held.has(`${reel},${row}`));
    };
    // Takes the given kinds from the board into level `lv`; returns what was taken.
    let collected = false; // the multiplier of this spin is taken once only
    const take = (kinds, lv) => {
      const wilds = kinds.includes('wilds') ? freshWilds() : [];
      const value = kinds.includes('multipliers') && won && !collected ? fromSymbols : 0;
      if (value) collected = true;
      multiplier += value;
      newStickyWilds = newStickyWilds.concat(wilds);
      stickyWilds = stickyWilds.concat(wilds);
      if (value || wilds.length) record(lv, value, wilds);
      return { value, wilds: wilds.length };
    };
    if (level >= 2) {
      const own = [m[`l${level}StickyWilds`] && 'wilds', m[`l${level}Persist`] && 'multipliers'].filter(Boolean);
      take(own, level);
    }
    const kindsOf = (carry) => (carry === 'both' ? ['wilds', 'multipliers'] : carry === 'none' ? [] : [carry]);
    const on = (symbol) => scatters.symbols.includes(symbol);
    const describeGem = (symbol, lv, spins, got) => ({ symbol, level: lv, spins, freeze: 'both', frozenMultiplier: got.value, frozenWilds: got.wilds });
    const nothing = { value: 0, wilds: 0 };
    const has = (kinds) => (kinds.includes('wilds') && freshWilds().length > 0) || (kinds.includes('multipliers') && won && !collected && fromSymbols > 0);
    if (on('GOLD')) {
      gem = describeGem('GOLD', level, m.spins.gold, nothing);
      action = { type: 'add', spins: m.spins.gold };
    } else if (on('DIAMOND') && level === 1) {
      const kinds = kindsOf(m.diamondCarries);
      if (!m.diamondNeedsFeature || has(kinds)) {
        gem = describeGem('DIAMOND', 2, m.spins.diamond, take(kinds, 2));
        action = { type: 'up', spins: m.spins.diamond };
      }
    } else if (on('DIAMOND') && level === 2 && m.diamondL2 !== 'no') {
      const kinds = m.diamondL2 === 'spins' ? [] : kindsOf(m.diamondCarries);
      const spins = m.diamondL2 === 'refreeze' ? 0 : m.spins.diamondLevel2;
      const needs = m.diamondL2 === 'refreeze' || (m.diamondL2 === 'both' && m.diamondNeedsFeature);
      if (!needs || has(kinds)) {
        gem = describeGem('DIAMOND', 2, spins, take(kinds, 2));
        if (spins) action = { type: 'add', spins };
      }
    } else if (on('EMERALD') && level === 2) {
      gem = describeGem('EMERALD', 3, m.spins.emerald, take(kindsOf(m.emeraldCarries), 3));
      action = { type: 'up', spins: m.spins.emerald };
    }
  }
  if (gem && gem.freeze && !(rule && rule.custom)) {
    const kinds = rule.gemKinds || (gem.freeze === 'both' ? ['multipliers', 'wilds'] : [gem.freeze]);
    const value = kinds.includes('multipliers') ? (awaited ? fromSymbols : collectable) : 0;
    const locked = new Set(stickyWilds.map(([reel, row]) => `${reel},${row}`));
    const wilds = kinds.includes('wilds')
      ? engine.findSymbol(grid, WILD).filter(([reel, row]) => !locked.has(`${reel},${row}`)) : [];
    if (!value && !wilds.length && !rule.always) {
      counting = counting.filter((s) => s !== gem.symbol);
      gem = null;
    } else {
      multiplier += value;
      newStickyWilds = newStickyWilds.concat(wilds);
      stickyWilds = stickyWilds.concat(wilds);
      if (gem.freeze === 'both') {
        gem.frozenMultiplier = value;
        gem.frozenWilds = wilds.length;
        // Both kinds per level: remember what this level froze, to take it back when it ends.
        frozen = { ...(frozen || {}), [gem.level]: { multiplier: value, wilds } };
      } else {
        gem.frozen = gem.freeze === 'multipliers' ? value : wilds.length;
      }
    }
  }
  // Collecting versions: on every level above the first, the multipliers of a winning
  // spin join the persistent multiplier, which is kept for the rest of the feature.
  if (rule && rule.collect && level >= 2) multiplier += collectable;
  // Auto-freeze versions: every open level's feature freezes by itself on each spin.
  const autoGems = rule;
  if (autoGems && autoGems.auto) {
    for (let open = 2; open <= level; open++) {
      if (autoGems.freeze[open] === 'multipliers') multiplier += collectable;
      if (autoGems.freeze[open] === 'wilds') {
        const locked = new Set(stickyWilds.map(([reel, row]) => `${reel},${row}`));
        const fresh = engine.findSymbol(grid, WILD).filter(([reel, row]) => !locked.has(`${reel},${row}`));
        newStickyWilds = newStickyWilds.concat(fresh);
        stickyWilds = stickyWilds.concat(fresh);
      }
    }
  }
  const outcome = capped
    ? { freeSpins: null, feature: { type: 'end', level, totalWin: state.totalWin + totalWin, capped: true } }
    : afterFreeSpin({ ...state, multiplier, stickyWilds, played, ...(frozen ? { frozen } : {}), ...(lockedCash ? { lockedCash } : {}) }, scatters.count, totalWin, counting, action);

  // A guaranteed level has been reached (forced or by itself): it needs no more
  // forcing, and the next guaranteed level starts its own count.
  const next = outcome.freeSpins;
  if (next && next.guarantee && outcome.feature && outcome.feature.type === 'levelUp') {
    const reached = outcome.feature.level;
    const span = { ...next.span };
    delete span[reached];
    // Only the first time: a level that has been played once is not guaranteed again.
    if (next.guarantee.includes(reached + 1) && !(reached + 1 in next.played)) span[reached + 1] = outcome.feature.awarded;
    next.span = span;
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
    lockedCash: lockedCash || [], // staged versions: [reel, row, value] of multiplier symbols locked for good
    gem, // gem versions: what the gem in view gave
    freeSpins: outcome.freeSpins,
    feature: outcome.feature,
  };
}

// Counter bookkeeping after a free spin: use up one spin of the current level and add
// the win, then apply scatters, then drop any levels that have run out.
// `action` (custom version): what the gem in view does to the counters, worked out by
// playFreeSpin: { type: 'add' | 'up', spins }.
function afterFreeSpin(state, scatterCount, win, scatterSymbols = [], action = null) {
  const counters = state.counters.slice();
  const top = counters.length - 1;
  counters[top] -= 1;
  const next = { ...state, counters, totalWin: state.totalWin + win };
  let feature = null;

  const gems = mathVersions.gemsFor(state.math, counters.length);
  const levelUpSpins = gems ? 0 : spinsFor(counters.length + 1, scatterCount, state.math);
  if (gems && gems.custom) {
    if (action && action.type === 'up') {
      counters.push(action.spins);
      feature = { type: 'levelUp', level: counters.length, awarded: action.spins };
    } else if (action) {
      counters[top] += action.spins;
      feature = { type: 'retrigger', level: counters.length, awarded: action.spins, added: counters.map((_, i) => (i === top ? action.spins : 0)) };
    }
  } else if (gems) {
    // Gem versions: the one gem in view adds its spins to its level, and moves the
    // game up when that is the level above.
    const symbol = scatterSymbols.find((s) => gems.symbols[s]);
    const gem = symbol && gems.symbols[symbol];
    if (gem && gems.freeze) {
      // Freeze versions: gold adds to the level played; diamond and emerald give spins
      // only when they open their level (the freeze itself is done in playFreeSpin).
      if (!gem.level) {
        counters[top] += gem.spins;
        feature = { type: 'retrigger', level: counters.length, awarded: gem.spins, added: counters.map((_, i) => (i === top ? gem.spins : 0)), gem: symbol };
      } else if (gem.level === counters.length + 1) {
        counters.push(gem.spins);
        feature = { type: 'levelUp', level: counters.length, awarded: gem.spins, gem: symbol };
      } else if (gem.level === counters.length && gem.again) {
        // Freezing again on its own level also adds spins there.
        counters[top] += gem.again;
        feature = { type: 'retrigger', level: counters.length, awarded: gem.again, added: counters.map((_, i) => (i === top ? gem.again : 0)), gem: symbol };
      } else {
        feature = { type: 'freeze', level: counters.length, gem: symbol };
      }
    } else if (gem && gem.level <= counters.length) {
      counters[gem.level - 1] += gem.spins;
      const added = counters.map((_, i) => (i === gem.level - 1 ? gem.spins : 0));
      feature = { type: 'retrigger', level: counters.length, awarded: added[top], added, gem: symbol };
    } else if (gem && gem.level === counters.length + 1) {
      counters.push(gem.spins);
      feature = { type: 'levelUp', level: counters.length, awarded: gem.spins, gem: symbol };
    }
  } else if (levelUpSpins) {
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
    // Custom version: what an ended level built up goes, or is kept, as chosen.
    if (gems && gems.custom) {
      const m = gems.custom;
      const frozen = { ...(next.frozen || {}) };
      const drop = (mine) => {
        const gone = new Set(mine.wilds.map(([reel, row]) => `${reel},${row}`));
        next.multiplier -= mine.multiplier;
        next.stickyWilds = next.stickyWilds.filter(([reel, row]) => !gone.has(`${reel},${row}`));
      };
      for (let ended = finishedLevel; ended > counters.length; ended--) {
        const mine = frozen[ended] || { multiplier: 0, wilds: [] };
        delete frozen[ended];
        if (ended === 3 && m.keepL3 === 'lvl2') {
          // Now part of what level 2 holds, and goes (or stays) with it.
          const two = frozen[2] || { multiplier: 0, wilds: [] };
          frozen[2] = { multiplier: two.multiplier + mine.multiplier, wilds: two.wilds.concat(mine.wilds) };
        } else if (ended === 3 ? m.keepL3 === 'no' : !m.keepL2) {
          drop(mine);
        }
      }
      next.frozen = frozen;
    } else if (gems && gems.freeze) {
      for (let ended = counters.length + 1; ended <= finishedLevel; ended++) {
        if (gems.freeze[ended] === 'both') {
          const mine = (next.frozen || {})[ended] || { multiplier: 0, wilds: [] };
          const gone = new Set(mine.wilds.map(([reel, row]) => `${reel},${row}`));
          next.multiplier -= mine.multiplier;
          next.stickyWilds = next.stickyWilds.filter(([reel, row]) => !gone.has(`${reel},${row}`));
          next.frozen = { ...next.frozen };
          delete next.frozen[ended];
        }
        if (gems.freeze[ended] === 'multipliers') next.multiplier = 0;
        if (gems.freeze[ended] === 'wilds') next.stickyWilds = [];
      }
    }
  }
  return { freeSpins: next, feature };
}

module.exports = { currentLevel, spinsFor, triggerRound, guaranteeBoost, roomUnderCap, forceScatters, afterBaseSpin, afterFreeSpin, drawMultiplier, playFreeSpin };
