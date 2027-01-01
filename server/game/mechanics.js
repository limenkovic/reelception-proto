'use strict';

// The free spins mechanics of the "custom" math version, as a set of choices made on
// the tuning screen. The reel 5 symbols are always: a diamond on level 1 (opens level
// 2) and an emerald on level 2 (opens level 3); everything else is a choice.
//
//   spins.base          free spins for 3, 4 and 5 scatters in the base game
//   spins.gold          spins a gold adds to the level being played
//   spins.diamond       spins level 2 starts with
//   spins.diamondLevel2 spins a diamond adds on level 2 (diamondL2 'spins' or 'both')
//   spins.emerald       spins level 3 starts with
//   goldL1/L2/L3        gold on reel 5 of that level
//   diamondCarries      what the diamond takes from the board into level 2:
//                       'wilds' | 'multipliers' | 'both' | 'none'
//   diamondNeedsFeature the diamond does nothing unless it has something to carry
//   diamondL2           diamond on level 2 too: 'no' | 'refreeze' (carries again) |
//                       'spins' (adds spins) | 'both'
//   emeraldCarries      what the emerald takes from the board into level 3
//   l2StickyWilds, l3StickyWilds  on that level every wild that lands stays
//   l2Persist, l3Persist          on that level the multipliers of a winning spin are
//                                 added to the persistent multiplier
//   keepL2              what level 2 built up is kept when play is back on level 1
//   keepL3              what level 3 built up: 'no' (gone when level 3 ends) | 'lvl2'
//                       (kept while level 2 lasts) | 'both' (kept on level 1 as well)
//
// "Built up" is the wilds and multiplier a level was given by its gem and collected by
// itself. A multiplier is only ever taken from a winning spin.

const CARRY = ['wilds', 'multipliers', 'both', 'none'];
const DIAMOND_L2 = ['no', 'refreeze', 'spins', 'both'];
const KEEP_L3 = ['no', 'lvl2', 'both'];
const MAX_SPINS = 50;

const DEFAULTS = {
  spins: { base: { 3: 9, 4: 12, 5: 15 }, gold: 3, diamond: 3, diamondLevel2: 1, emerald: 1 },
  goldL1: false,
  goldL2: false,
  goldL3: false,
  diamondCarries: 'wilds',
  diamondNeedsFeature: false,
  diamondL2: 'no',
  emeraldCarries: 'both',
  l2StickyWilds: true,
  l2Persist: true,
  l3StickyWilds: true,
  l3Persist: true,
  keepL2: false,
  keepL3: 'no',
};

const copy = (mechanics) => JSON.parse(JSON.stringify(mechanics));

// A full, valid set of choices: anything missing or invalid falls back to the default.
function clean(input) {
  const from = input && typeof input === 'object' ? input : {};
  const out = copy(DEFAULTS);
  const spins = (value, fallback, least = 1) => (Number.isInteger(value) && value >= least && value <= MAX_SPINS ? value : fallback);
  const given = from.spins && typeof from.spins === 'object' ? from.spins : {};
  for (const count of [3, 4, 5]) out.spins.base[count] = spins((given.base || {})[count], DEFAULTS.spins.base[count]);
  for (const key of ['gold', 'diamond', 'diamondLevel2', 'emerald']) out.spins[key] = spins(given[key], DEFAULTS.spins[key]);
  for (const key of ['goldL1', 'goldL2', 'goldL3', 'diamondNeedsFeature', 'l2StickyWilds', 'l2Persist', 'l3StickyWilds', 'l3Persist', 'keepL2']) {
    if (typeof from[key] === 'boolean') out[key] = from[key];
  }
  if (CARRY.includes(from.diamondCarries)) out.diamondCarries = from.diamondCarries;
  if (CARRY.includes(from.emeraldCarries)) out.emeraldCarries = from.emeraldCarries;
  if (DIAMOND_L2.includes(from.diamondL2)) out.diamondL2 = from.diamondL2;
  if (KEEP_L3.includes(from.keepL3)) out.keepL3 = from.keepL3;
  return out;
}

// Which kinds a carry choice covers.
const kindsOf = (carry) => (carry === 'both' ? ['wilds', 'multipliers'] : carry === 'none' ? [] : [carry]);

// The gems on reel 5 of each level.
function gemsOnLevel(mechanics, level) {
  const gems = [];
  if (mechanics[`goldL${level}`]) gems.push('GOLD');
  if (level === 1 || (level === 2 && mechanics.diamondL2 !== 'no')) gems.push('DIAMOND');
  if (level === 2) gems.push('EMERALD');
  return gems;
}

// What a gem landing on reel 5 could take from the board, per level: used by the game
// to hold the last reel briefly when the other reels show something of that kind.
function anticipation(mechanics) {
  const diamond = kindsOf(mechanics.diamondCarries);
  const again = ['refreeze', 'both'].includes(mechanics.diamondL2) ? diamond : [];
  return {
    1: diamond,
    2: [...new Set([...again, ...kindsOf(mechanics.emeraldCarries)])],
    3: [],
  };
}

// Plain-language rules for the game's information panel.
function describe(mechanics) {
  const carried = { wilds: 'the wilds in view', multipliers: 'the multiplier of a winning spin', both: 'the wilds in view and the multiplier of a winning spin', none: 'nothing' };
  const plural = (n) => `${n} ${n === 1 ? 'spin' : 'spins'}`;
  const goldOn = [1, 2, 3].filter((level) => mechanics[`goldL${level}`]);
  const symbols = {};
  if (goldOn.length) symbols.GOLD = `Free spins, reel 5, on level${goldOn.length > 1 ? 's' : ''} ${goldOn.join(', ')}. Adds ${plural(mechanics.spins.gold)} to the level being played.`;
  const again = { refreeze: ' On level 2 it carries again.', spins: ` On level 2 it adds ${plural(mechanics.spins.diamondLevel2)}.`, both: ` On level 2 it carries again and adds ${plural(mechanics.spins.diamondLevel2)}.`, no: '' }[mechanics.diamondL2];
  symbols.DIAMOND = `Free spins, reel 5, on level 1${mechanics.diamondL2 === 'no' ? '' : ' and 2'}. Starts level 2 with ${plural(mechanics.spins.diamond)} and carries ${carried[mechanics.diamondCarries]} into it.${mechanics.diamondNeedsFeature ? ' With nothing to carry it does nothing.' : ''}${again}`;
  symbols.EMERALD = `Free spins, reel 5, on level 2. Starts level 3 with ${plural(mechanics.spins.emerald)} and carries ${carried[mechanics.emeraldCarries]} into it.`;
  const level = (sticky, persist) => [sticky && 'every wild that lands stays', persist && 'the multipliers of a winning spin are added to a multiplier that stays'].filter(Boolean).join(', and ') || 'nothing more is collected';
  const notes = [
    'Level 1: wilds and multipliers count for the spin they land on.',
    `Level 2: ${level(mechanics.l2StickyWilds, mechanics.l2Persist)}. ${mechanics.keepL2 ? 'What level 2 built up is kept back on level 1.' : 'What level 2 built up is gone when it ends.'}`,
    `Level 3: ${level(mechanics.l3StickyWilds, mechanics.l3Persist)}. ${{ no: 'What level 3 built up is gone when it ends.', lvl2: 'What level 3 built up is kept while level 2 lasts.', both: 'What level 3 built up is kept to the end of the feature.' }[mechanics.keepL3]}`,
    'Levels change without a dialog while the next spin is under way.',
  ];
  return { symbols, notes };
}

module.exports = { DEFAULTS, clean, kindsOf, gemsOnLevel, anticipation, describe };
