'use strict';

// Builds server/game/reelsets.js from the symbol counts below. This is where the reel
// strips are tuned: change the counts, run
//
//   node scripts/build_reelsets.js          (prints the figures, writes nothing)
//   node scripts/build_reelsets.js --write  (also saves the reel sets)
//
// then `node scripts/simulate.js` to measure the result.
// The order of symbols on a strip is a seeded shuffle, so the same counts always give
// the same strips. Hand edits to reelsets.js still work but are lost on the next
// --write.

const config = require('../server/game/config');
const math = require('./lib/math');
const { buildSet } = require('./lib/strips');
const { writeReelSets } = require('./lib/reelsetFile');

const reels = (make) => [0, 1, 2, 3, 4].map(make);

// Low paying J Q K A, high paying SOLDIER ARCHITECT HACKER, then BOSS and AGENT, which
// pay more and are rarer.

// Base game: the symbols step down evenly from the lowest paying to the highest, so
// every symbol is a little rarer than the one before it (also where two pay the same)
// and the portraits come up often enough to matter. Wilds are the main dial for the
// line return. The ordinary set carries few scatters, so a natural trigger is rare; the
// scatter-rich copy brings most of the features. Scatters sit mostly on reels 2 to 4
// and hardly on reel 5: two of them land before the last reel often (anticipation),
// while the third stays rare, about six anticipations for every feature.
const BASE = { J: 11, Q: 10, K: 9, A: 8, SOLDIER: 7, ARCHITECT: 6, HACKER: 5, BOSS: 4, AGENT: 3 };
// Reels 4 and 5 carry extra high paying symbols, which brings their four and five of a
// kind closer to the three of a kind.
const BASE_LATE = {
  3: { SOLDIER: 1, ARCHITECT: 1, HACKER: 1, BOSS: 1, AGENT: 1 },
  4: { SOLDIER: 2, ARCHITECT: 2, HACKER: 2, BOSS: 1, AGENT: 1 },
};
const BASE_WILDS = [4, 5, 5, 7, 6];
const BASE_SCATTERS = [1, 1, 2, 2, 1];
const RICH_SCATTERS = [4, 6, 6, 6, 1];
// Stacked base reels: the same symbols in stacks of three, so a reel often shows one
// symbol top to bottom and a win lands on several lines at once. Counts are multiples
// of three. Wilds come stacked too.
const STACKED = { J: 9, Q: 9, K: 6, A: 6, SOLDIER: 6, ARCHITECT: 6, HACKER: 3, BOSS: 3, AGENT: 3 };
const STACKED_WILDS = [6, 6, 6, 3, 3];
const STACK = { baseStacked: 3, fsStacked: 3 };
const baseReel = (i, scatters) => {
  const counts = { ...BASE };
  for (const [symbol, extra] of Object.entries(BASE_LATE[i] || {})) counts[symbol] += extra;
  return { ...counts, WILD: BASE_WILDS[i], SILVER: scatters };
};

// Free spins: built from the base game sets, without scatters. The base and the
// stacked copy carry about half the wilds of the base game and few multiplier symbols
// (CASH); the wild-rich set has the base game's wilds and few multiplier symbols, the
// multiplier-rich set the other way round. Which set a level draws, and how often, is
// set by the weights in FS_REELS (server/game/config.js); the R lands by chance and is
// not on the strips.
const FS_WILDS = { few: [2, 3, 3, 4, 3], rich: BASE_WILDS };
const FS_CASH = { few: 2, rich: 5 };
const FS_STACKED_WILDS = [3, 3, 3, 3, 0];
const FS_STACKED_CASH = 2;
const fsReel = (counts, wilds, cash) => (i) => ({ ...counts(i), WILD: wilds[i], CASH: cash });
const baseSymbols = (i) => { const { WILD, SILVER, ...rest } = baseReel(i, 0); return rest; };

const DESIGN = {
  base: reels((i) => baseReel(i, BASE_SCATTERS[i])),
  baseRich: reels((i) => baseReel(i, RICH_SCATTERS[i])),
  baseStacked: reels((i) => ({ ...STACKED, WILD: STACKED_WILDS[i], SILVER: BASE_SCATTERS[i] })),
  fsBase: reels(fsReel(baseSymbols, FS_WILDS.few, FS_CASH.few)),
  fsWild: reels(fsReel(baseSymbols, FS_WILDS.rich, FS_CASH.few)),
  fsMult: reels(fsReel(baseSymbols, FS_WILDS.few, FS_CASH.rich)),
  fsStacked: reels(fsReel(() => STACKED, FS_STACKED_WILDS, FS_STACKED_CASH)),
};


const SEEDS = { base: 1000, baseRich: 1500, baseStacked: 1700, fsBase: 2300, fsWild: 2400, fsMult: 2500, fsStacked: 2700 };

function build() {
  const sets = {};
  for (const mode of Object.keys(DESIGN)) sets[mode] = buildSet(DESIGN[mode], SEEDS[mode], STACK[mode] || 1);
  return sets;
}

module.exports = { DESIGN, build };

if (require.main === module) {
  const sets = build();
  // Measure the new sets. The strips are rewritten in place, so a set that is new in
  // this run gets its list first.
  for (const mode of Object.keys(sets)) {
    if (!config.REEL_SETS[mode]) config.REEL_SETS[mode] = sets[mode].map(() => []);
    config.REEL_SETS[mode].forEach((strip, reel) => strip.splice(0, strip.length, ...sets[mode][reel]));
  }
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const perSpin = (mode, symbols) => sets[mode].reduce((sum, strip) => sum + symbols.reduce((n, symbol) => n + math.expectedInView(strip, symbol), 0), 0).toFixed(2);
  for (const mode of Object.keys(sets)) {
    const line = math.lineReturn(sets[mode]);
    console.log(`${mode.padEnd(8)} lengths ${sets[mode].map((s) => s.length).join(',')} | line return ${pct(line.rtp)} | spins that win ${pct(math.spinHitRate(sets[mode], 100000))} | per spin: wilds ${perSpin(mode, ['WILD'])}, multipliers ${perSpin(mode, ['CASH'])}, scatters ${perSpin(mode, config.SCATTERS)}`);
  }
  const gaps = math.triggerGaps();
  console.log(`base  return ${pct(math.baseReturn())} over the base reel sets | feature every ${gaps.mean.toFixed(1)} spins, ${pct(gaps.rich)} of them from the rich reels (drawn on ${pct(gaps.richSpins)} of spins)`);
  const features = Number((process.argv.find((a) => a.startsWith('--features=')) || '').split('=')[1]) || 100000;
  const sim = math.simulateFeatures(features, 11);
  console.log(`features (${features.toLocaleString('en')} simulated): average ${sim.average.toFixed(1)}x bet, median ${sim.median.toFixed(1)}x | free spins return ${pct(sim.average / gaps.mean)} | ${(sim.spins / features).toFixed(1)} spins | level 2 in ${pct(sim.reached[2] / features)}, level 3 in ${pct(sim.reached[3] / features)}`);
  if (process.argv.includes('--write')) {
    writeReelSets(sets);
    console.log('Saved server/game/reelsets.js');
  }
}
