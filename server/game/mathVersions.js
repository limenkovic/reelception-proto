'use strict';

const config = require('./config');

// Math versions the admin can switch between. A version is a named set of maths with
// its own small variations of the mechanics; the server plays every new paid round on
// the version that is current at that moment, and a free spins feature finishes on the
// version it started with (state.math).
//
// `overrides` holds what differs from the config:
//   rules      { level: rule } replaces FREE_SPINS.rules[level]
//   reelSets   { mode: name of the reel set in REEL_SETS used instead }; mode is base,
//              baseRich, fs1, fs2 or fs3
//   richChance chance that a base spin is drawn from the scatter-rich base reels
//   gems       the gem way of moving between levels, see GEMS below
// Everything else (paytable, multiplier values, win cap, buy options) is shared.
const BASE_RULES = config.FREE_SPINS.rules;
const SWAPPED_RULES = {
  // About 0.6 wilds per level 2 spin before any are locked, in the same proportions.
  2: { ...BASE_RULES[3], wildChance: [6, 12, 12, 15, 15] },
  3: BASE_RULES[2],
};

// Gem versions. The base game works as in the other versions (scatters on all five
// reels, three or more start level 1 with the usual number of spins), only the scatter
// is the SILVER gem. In free spins the gems are on reel 5 only and one is enough: each
// adds `spins` spins to its `level` the moment it lands. If that level is the one above
// the level being played, the game moves up to it; otherwise the spins go on that
// level's counter (the current level or a paused one below).
// EMERALD is only on the level 2 and level 3 reels.
const GEMS = {
  start: { symbol: 'SILVER' },
  symbols: {
    GOLD: { level: 1, spins: 5 },
    DIAMOND: { level: 2, spins: 3 },
    EMERALD: { level: 3, spins: 1 },
  },
};

// Freeze versions (5 and 6). Gems as above (silver in the base game, the others on
// reel 5 in free spins), but the levels' features only build up when a gem freezes
// what is on the board:
//   GOLD     adds its spins to the level being played.
//   DIAMOND  on level 1 starts level 2 with its spins; on any level it freezes the
//            level 2 feature from the board.
//   EMERALD  (levels 2 and 3 only) on level 2 starts level 3 with its spins; on any
//            level it freezes the level 3 feature from the board.
// A diamond or emerald with nothing new to freeze in view does nothing at all. One
// that freezes again on its own level (diamond on 2, emerald on 3) also adds `again`
// spins there.
// `freeze` says what each level's feature is: 'multipliers' adds the multipliers in
// view to the persistent multiplier, 'wilds' makes the wilds in view sticky. A level's
// frozen feature lasts while that level is open and is reset when it ends.
const freezeGems = (freeze) => ({
  start: { symbol: 'SILVER' },
  freeze,
  symbols: {
    GOLD: { spins: 3 },
    DIAMOND: { level: 2, spins: 3, again: 1 },
    EMERALD: { level: 3, spins: 3, again: 1 },
  },
});
// The levels themselves add nothing between freezes. Each shows its own range of
// multiplier values ([value, weight]): x2-x10 on level 1, x5-x20 on level 2, x10-x100
// on level 3.
const FREEZE_RULES = {
  1: { multiplierValues: [[2, 900], [3, 600], [4, 250], [5, 150], [8, 60], [10, 30]] },
  2: { multiplierValues: [[5, 150], [8, 60], [10, 30], [15, 8], [20, 4]] },
  3: { multiplierValues: [[10, 30], [15, 8], [20, 4], [25, 2], [50, 1], [75, 1], [100, 1]] },
};
// Auto-freeze versions (7 and 8): as the freeze versions, but a level's feature
// freezes by itself on every spin while the level is open (on level 3 both do). There
// is one gem besides gold: EMERALD (levels 1 and 2) starts the level above with its
// spins and freezes that level's feature from the board; with nothing to freeze it
// does nothing. Level 3 has only gold.
const autoFreezeGems = (freeze) => ({
  start: { symbol: 'SILVER' },
  freeze,
  auto: true,
  multipliersNeedWin: true, // a multiplier is collected only from a winning spin
  symbols: {
    GOLD: { spins: 3 },
    EMERALD: { next: true, spins: 3 },
  },
});

// Version 9: the levels have no feature of their own. One gem (EMERALD, levels 1 and
// 2) starts the next level - 5 spins on level 2, 3 on level 3 - and freezes both the
// multipliers (of a winning spin) and the wilds in view. Nothing freezes in between,
// and what a level froze is taken back when that level ends. No gold.
const BOTH_GEMS = {
  start: { symbol: 'SILVER' },
  freeze: { 2: 'both', 3: 'both' },
  multipliersNeedWin: true,
  symbols: { EMERALD: { next: true, spins: { 2: 5, 3: 3 } } },
};

// Version 10: as version 9, but the emerald freezes only the wilds in view into the
// level above (they go when that level ends). The multiplier is collected instead: on
// levels 2 and 3 the multipliers of every winning spin join the persistent multiplier.
// Level 3 carries on from what level 2 collected, and the multiplier is never reset:
// it stays when play returns to a lower level, level 1 included.
const COLLECT_GEMS = { ...BOTH_GEMS, gemKinds: ['wilds'], collect: true };

// Version 10 sells scatters, not levels: the buying spin lands exactly 3, 4 or 5 and
// the feature then plays as one won in the base game. Prices are placeholders.
const BUY_SCATTERS = [
  { id: 1, name: '3 scatters', text: 'Starts free spins with 10 spins.', price: 100, guarantee: [], scatters: 3 },
  { id: 2, name: '4 scatters', text: 'Starts free spins with 15 spins.', price: 150, guarantee: [], scatters: 4 },
  { id: 3, name: '5 scatters', text: 'Starts free spins with 20 spins.', price: 200, guarantee: [], scatters: 5 },
];

// Version 11, staged: level 1 plays plainly. The emerald opens level 2 with 3 spins,
// carrying the wilds in view; on level 2 every wild sticks and the multipliers of a
// winning spin are collected, for as long as level 2 is open. The emerald there opens
// level 3 with 1 spin, which keeps level 2's wilds and multiplier; what lands on it -
// wilds and multiplier symbols - is locked in place to the end of the feature. The
// emerald always acts.
const STAGED_GEMS = {
  start: { symbol: 'SILVER' },
  freeze: { 2: 'both', 3: 'both' },
  gemKinds: ['wilds'],
  always: true,
  staged: true,
  multipliersNeedWin: true,
  symbols: { EMERALD: { next: true, spins: { 2: 3, 3: 1 } } },
};
const buySpins = (spins) => [3, 4, 5].map((scatters, i) => ({
  id: i + 1, name: `${scatters} scatters`, text: `Starts free spins with ${spins[i]} spins.`, price: [100, 150, 200][i], guarantee: [], scatters,
}));

// Free spins start more often in these versions: about 1 spin in 125.
const FREEZE_RICH_CHANCE = 0.1055;
const freezeSets = (suffix) => ({ base: 'baseG', baseRich: 'baseRichG', fs1: `fs1${suffix}`, fs2: `fs2${suffix}`, fs3: `fs3${suffix}` });

// The custom version: its free spins mechanics are a set of choices made on the tuning
// screen (mechanics.js), so its rules are built from the choices in force.
const mechanicsLib = require('./mechanics');
const CUSTOM_ID = 'custom';
const CUSTOM_GEMS_PER_REEL = 2; // of each gem a level carries, on reel 5
let customMechanics = mechanicsLib.clean();
let customRevision = 1;
let customBuilt = null;

// The level's reels with the gems its choices call for on reel 5, spread evenly.
function customStrips(level) {
  const strips = config.REEL_SETS[`fs${level}l`].map((strip) => strip.slice());
  const reel = strips[4].filter((symbol) => !config.SCATTERS.includes(symbol));
  const gems = mechanicsLib.gemsOnLevel(customMechanics, level).flatMap((gem) => Array(CUSTOM_GEMS_PER_REEL).fill(gem));
  const gap = Math.floor(reel.length / Math.max(1, gems.length));
  gems.forEach((gem, i) => reel.splice(i * (gap + 1) + Math.floor(gap / 2), 0, gem));
  strips[4] = reel;
  return strips;
}

function customOverrides() {
  if (customBuilt) return customBuilt;
  const m = customMechanics;
  customBuilt = {
    gems: {
      start: { symbol: 'SILVER' },
      custom: m,
      revision: customRevision,
      triggerDialog: true, // winning free spins shows the dialog; level changes do not
      // For the game: which kinds each level's gems could take from the board.
      freeze: { 2: m.diamondCarries, 3: m.emeraldCarries },
      anticipate: mechanicsLib.anticipation(m),
      describe: mechanicsLib.describe(m),
      symbols: {
        GOLD: { spins: m.spins.gold },
        DIAMOND: { level: 2, spins: m.spins.diamond },
        EMERALD: { level: 3, spins: m.spins.emerald },
      },
    },
    buyBonus: buySpins([3, 4, 5].map((count) => m.spins.base[count])),
    rules: FREEZE_RULES,
    richChance: FREEZE_RICH_CHANCE,
    awards: { 1: { ...m.spins.base } },
    reelSets: { base: 'baseG', baseRich: 'baseRichG' },
    strips: { fs1: customStrips(1), fs2: customStrips(2), fs3: customStrips(3) },
  };
  return customBuilt;
}

const getMechanics = () => JSON.parse(JSON.stringify(customMechanics));

// Puts a set of choices in force for the custom version.
function setMechanics(mechanics) {
  customMechanics = mechanicsLib.clean(mechanics);
  customRevision += 1;
  customBuilt = null;
}

const VERSIONS = [
  {
    id: 'v1',
    name: 'Version 1',
    description: 'Level 2 builds the persistent multiplier, level 3 collects sticky wilds.',
    overrides: {},
  },
  {
    id: 'v2',
    name: 'Version 2',
    description: 'Levels 2 and 3 swapped: level 2 collects sticky wilds, level 3 builds the persistent multiplier.',
    overrides: {
      rules: SWAPPED_RULES,
      // The symbols follow the mechanic, the scatters stay where the level has them.
      reelSets: { fs2: 'fs2b', fs3: 'fs3b' },
    },
  },
  {
    id: 'v3',
    name: 'Version 3',
    description: 'Fast gems: three silver start free spins as usual; in free spins one gem on reel 5 is enough: gold +5 level 1, diamond +3 level 2, emerald +1 level 3. Level mechanics as Version 1.',
    overrides: {
      gems: GEMS,
      reelSets: { base: 'baseG', baseRich: 'baseRichG', fs1: 'fs1g', fs2: 'fs2g', fs3: 'fs3g' },
    },
  },
  {
    id: 'v4',
    name: 'Version 4',
    description: 'Fast gems with the level mechanics of Version 2: level 2 collects sticky wilds, level 3 builds the persistent multiplier.',
    overrides: {
      gems: GEMS,
      rules: SWAPPED_RULES,
      reelSets: { base: 'baseG', baseRich: 'baseRichG', fs1: 'fs1g', fs2: 'fs2gb', fs3: 'fs3gb' },
    },
  },
  {
    id: 'v5',
    name: 'Version 5',
    description: 'Freeze gems: gold +3 spins on the current level; diamond opens level 2 and freezes the multipliers in view into the persistent multiplier; emerald opens level 3 and freezes the wilds in view as sticky. A level\'s freezes are reset when it ends.',
    overrides: {
      gems: freezeGems({ 2: 'multipliers', 3: 'wilds' }),
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      reelSets: freezeSets('h'),
    },
  },
  {
    id: 'v6',
    name: 'Version 6',
    description: 'Freeze gems, features swapped: diamond opens level 2 and freezes the wilds in view as sticky; emerald opens level 3 and freezes the multipliers in view into the persistent multiplier.',
    overrides: {
      gems: freezeGems({ 2: 'wilds', 3: 'multipliers' }),
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      reelSets: freezeSets('i'),
    },
  },
  {
    id: 'v7',
    name: 'Version 7',
    description: 'Automatic freeze: on level 2 every multiplier in view joins the persistent multiplier, on level 3 every wild also sticks. Gold +3 spins; one emerald opens the next level and freezes its feature from the board.',
    overrides: {
      gems: autoFreezeGems({ 2: 'multipliers', 3: 'wilds' }),
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      reelSets: freezeSets('j'),
    },
  },
  {
    id: 'v8',
    name: 'Version 8',
    description: 'Automatic freeze, features swapped: on level 2 every wild sticks, on level 3 every multiplier in view also joins the persistent multiplier.',
    overrides: {
      gems: autoFreezeGems({ 2: 'wilds', 3: 'multipliers' }),
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      reelSets: freezeSets('k'),
    },
  },
  {
    id: 'v9',
    name: 'Version 9',
    description: 'One R: 10/15/20 free spins from the base game; the emerald opens level 2 with 5 spins, then level 3 with 3, each time freezing the multipliers and wilds in view. Nothing freezes in between; a level takes its freezes with it.',
    overrides: {
      gems: BOTH_GEMS,
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      awards: { 1: { 3: 10, 4: 15, 5: 20 } },
      reelSets: freezeSets('l'),
    },
  },
  {
    id: CUSTOM_ID,
    name: 'Custom',
    description: 'The free spins mechanics chosen on the tuning screen.',
    get overrides() { return customOverrides(); },
  },
  {
    id: 'v11',
    name: 'Version 11',
    description: 'Staged: level 1 plain; level 2 (3 spins) sticks wilds and collects multipliers while it lasts; level 3 (1 spin) locks what lands on it, wilds and multiplier symbols, for the rest of the feature. 9/12/15 spins.',
    overrides: {
      gems: STAGED_GEMS,
      buyBonus: buySpins([9, 12, 15]),
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      awards: { 1: { 3: 9, 4: 12, 5: 15 } },
      reelSets: freezeSets('l'),
    },
  },
  {
    id: 'v10',
    name: 'Version 10',
    description: 'One R, collecting: the emerald opens the next level and freezes the wilds in view into it. On levels 2 and 3 the multipliers of every winning spin join a persistent multiplier that is kept to the end of the feature.',
    overrides: {
      gems: COLLECT_GEMS,
      buyBonus: BUY_SCATTERS,
      rules: FREEZE_RULES,
      richChance: FREEZE_RICH_CHANCE,
      awards: { 1: { 3: 10, 4: 15, 5: 20 } },
      reelSets: freezeSets('l'),
    },
  },
];

// The version new rounds are played on until the admin picks another.
const DEFAULT_ID = 'custom';
let currentId = DEFAULT_ID;

const list = () => VERSIONS.map(({ id, name, description }) => ({ id, name, description }));
const get = (id) => VERSIONS.find((v) => v.id === id) || null;
const current = () => get(currentId);
// A feature state without a version (tools, tests) plays on the first one.
const orFirst = (id) => get(id) || VERSIONS[0];

// Returns the version now in use, or null if there is no such id.
function select(id) {
  const version = get(id);
  if (version) currentId = id;
  return version;
}

// What a free spins level adds on this version.
function rulesFor(id, level) {
  const { rules } = orFirst(id).overrides;
  return (rules && rules[level]) || BASE_RULES[level] || {};
}

const setFor = (id, mode) => {
  const { reelSets, strips } = orFirst(id).overrides;
  if (strips && strips[mode]) return strips[mode];
  return config.REEL_SETS[(reelSets && reelSets[mode]) || mode];
};

// Reel strips for a level on this version (0 = base game).
const stripsFor = (id, level) => setFor(id, config.modeFor(level));

// Base game of this version: the ordinary reels, the scatter-rich reels, the chance
// that a spin is drawn from the rich ones, and the scatters needed to start free spins.
function baseGame(id) {
  const { richChance } = orFirst(id).overrides;
  return {
    strips: setFor(id, 'base'),
    richStrips: setFor(id, 'baseRich'),
    richChance: richChance === undefined ? config.RICH_REELS.chance : richChance,
    need: Math.min(...Object.keys(config.FREE_SPINS.awards[1]).map(Number)),
  };
}

// The gem rules of this version, or null if it moves between levels by scatter count.
// With `level` (the free spins level being played), a gem that opens "the next level"
// is given that level's number, and left out where there is no level above.
function gemsFor(id, level = undefined) {
  const gems = orFirst(id).overrides.gems || null;
  if (!gems || level === undefined) return gems;
  const symbols = {};
  for (const [symbol, gem] of Object.entries(gems.symbols)) {
    if (!gem.next) symbols[symbol] = gem;
    else if (gems.freeze[level + 1]) {
      const spins = typeof gem.spins === 'object' ? gem.spins[level + 1] : gem.spins;
      symbols[symbol] = { ...gem, level: level + 1, spins };
    }
  }
  return { ...gems, symbols };
}

// Goes up whenever the rules of this version change while the server runs (the custom
// version's choices); 0 for the fixed versions.
const revision = (id) => (gemsFor(id) || {}).revision || 0;

// The buy bonus options of this version.
const buyBonus = (id) => orFirst(id).overrides.buyBonus || config.BUY_BONUS;

// FREE_SPINS as the client should see it for this version.
function freeSpinsConfig(id) {
  const rules = {};
  for (const level of Object.keys(BASE_RULES)) rules[level] = rulesFor(id, Number(level));
  const awards = { ...config.FREE_SPINS.awards, ...(orFirst(id).overrides.awards || {}) };
  return { ...config.FREE_SPINS, awards, rules, gems: gemsFor(id) };
}

module.exports = { list, get, current, select, rulesFor, stripsFor, baseGame, gemsFor, buyBonus, freeSpinsConfig, revision, CUSTOM_ID, getMechanics, setMechanics };
