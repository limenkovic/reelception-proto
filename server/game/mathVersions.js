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
];

let currentId = VERSIONS[0].id;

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
  const { reelSets } = orFirst(id).overrides;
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
const gemsFor = (id) => orFirst(id).overrides.gems || null;

// FREE_SPINS as the client should see it for this version.
function freeSpinsConfig(id) {
  const rules = {};
  for (const level of Object.keys(BASE_RULES)) rules[level] = rulesFor(id, Number(level));
  return { ...config.FREE_SPINS, rules, gems: gemsFor(id) };
}

module.exports = { list, get, current, select, rulesFor, stripsFor, baseGame, gemsFor, freeSpinsConfig };
