'use strict';

// Builds server/game/reelsets.js from the symbol counts below. This is where the reel
// strips are tuned: change the counts, run
//
//   node scripts/build_reelsets.js          (prints the figures, writes nothing)
//   node scripts/build_reelsets.js --write  (also saves the reel sets)
//
// then `npm run constraints` to check the result against the design constraints.
// The order of symbols on a strip is a seeded shuffle, so the same counts always give
// the same strips. Hand edits to reelsets.js still work but are lost on the next
// --write.

const config = require('../server/game/config');
const math = require('./lib/math');
const { buildSet } = require('./lib/strips');
const { writeReelSets } = require('./lib/reelsetFile');

const reels = (make) => [0, 1, 2, 3, 4].map(make);
const at = (list) => (i) => list[i];

// Low paying J Q K A, high paying BOSS SOLDIER ARCHITECT HACKER AGENT.

// Base game: mostly low symbols, few portraits. Scatters set the trigger frequency,
// wilds are the main dial for the line return.
const BASE = { J: 9, Q: 8, K: 8, A: 7, BOSS: 3, SOLDIER: 2, ARCHITECT: 2, HACKER: 2, AGENT: 1 };

// Free spins. Levels 1 and 2 are built for how often they win: the first three reels
// are packed with J and Q so that three of a kind (a small win) comes up often. On
// level 2 reels 4 and 5 are an even mix, so longer wins stay rare; on level 1 they
// lean towards J and Q too (TAIL_ONE), so wins run on to four and five of a kind.
const HIGH_ONE = { BOSS: 1, SOLDIER: 1, ARCHITECT: 1, HACKER: 1, AGENT: 1 };
const HIGH_FEW = { BOSS: 2, SOLDIER: 2, ARCHITECT: 2, HACKER: 1, AGENT: 1 };
const TAIL_ONE = { J: 13, Q: 11, K: 5, A: 5, BOSS: 3, SOLDIER: 2, ARCHITECT: 2, HACKER: 2, AGENT: 1 };
const EVEN = { J: 6, Q: 6, K: 6, A: 6, BOSS: 5, SOLDIER: 5, ARCHITECT: 4, HACKER: 4, AGENT: 3 };
// Level 3 keeps a mix where neighbouring reels match less often.
const LETTERS = { J: 8, Q: 8, K: 7, A: 7, BOSS: 4, SOLDIER: 4, ARCHITECT: 3, HACKER: 2, AGENT: 2 };
const PORTRAITS = { J: 4, Q: 4, K: 4, A: 4, BOSS: 7, SOLDIER: 6, ARCHITECT: 6, HACKER: 5, AGENT: 5 };

const DESIGN = {
  // Reels 2 and 4 carry one more J than the others, reel 1 one more Q. Wilds sit
  // mostly on the first three reels, where they do the most for the line return.
  // Scatters are few: on their own they start free spins about once in 270 spins,
  // and the dry spell guarantee (config.TRIGGER_GUARANTEE) supplies the rest.
  base: reels((i) => ({
    ...BASE,
    ...(i % 2 ? { J: BASE.J + 1 } : {}),
    ...(i === 0 ? { Q: BASE.Q + 1 } : {}),
    WILD: at([4, 3, 4, 2, 2])(i),
    BONUS: at([2, 1, 1, 1, 1])(i),
  })),
  // Level 1, the collector: about 6 spins in 10 win, with wilds on every reel. Three
  // scatters on every reel take about 4 features in 10 on to level 2.
  fs1: reels((i) => (i < 3
    ? { J: 18, Q: 16, K: 4, A: 2, ...HIGH_ONE, WILD: at([1, 2, 2])(i), BONUS: 3 }
    : { ...TAIL_ONE, WILD: 1, BONUS: 3, CASH: 1 })),
  // Level 2: about a quarter of the spins win. Multiplier symbols on every reel, one in
  // view per spin on average.
  fs2: reels((i) => (i < 3
    ? { J: 11, Q: 10, K: 7, A: 6, ...HIGH_FEW, WILD: at([0, 0, 1])(i), CASH: at([3, 3, 3])(i), BONUS: at([3, 0, 3])(i) }
    : { ...EVEN, CASH: at([0, 0, 0, 3, 4])(i), BONUS: at([0, 0, 0, 0, 3])(i) })),
  // Level 3: wilds on reels 3, 4 and 5, one landing per spin on average. With none on
  // reels 1 and 2 a line still needs a real pair to start, which keeps sticky wilds
  // from paying on every line.
  fs3: reels((i) => ({ ...(i % 2 ? PORTRAITS : LETTERS), WILD: at([0, 0, 6, 6, 5])(i), BONUS: at([0, 0, 1, 0, 0])(i) })),
};

const SEEDS = { base: 1000, fs1: 2000, fs2: 3000, fs3: 4000 };

function build() {
  const sets = {};
  for (const mode of config.MODES) sets[mode] = buildSet(DESIGN[mode], SEEDS[mode]);
  return sets;
}

module.exports = { DESIGN, build };

if (require.main === module) {
  const sets = build();
  for (const mode of config.MODES) config.REEL_SETS[mode] = sets[mode]; // measure the new sets
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const perSpin = (mode, symbol) => sets[mode].reduce((sum, strip) => sum + math.expectedInView(strip, symbol), 0).toFixed(2);
  for (const mode of config.MODES) {
    const line = math.lineReturn(sets[mode]);
    console.log(`${mode.padEnd(5)} lengths ${sets[mode].map((s) => s.length).join(',')} | line return ${pct(line.rtp)} | spins that win ${pct(math.spinHitRate(sets[mode], 100000))} | per spin: wilds ${perSpin(mode, 'WILD')}, multipliers ${perSpin(mode, 'CASH')}, scatters ${perSpin(mode, 'BONUS')}`);
  }
  const trigger = Object.values(math.triggerChances(sets.base)).reduce((a, b) => a + b, 0);
  const hp = ['BOSS', 'SOLDIER', 'ARCHITECT', 'HACKER', 'AGENT'];
  const flat = sets.base.flat();
  const natural = Object.values(math.naturalTriggerChances(sets.base)).reduce((a, b) => a + b, 0);
  console.log(`base  high paying share ${pct(flat.filter((s) => hp.includes(s)).length / flat.length)} | feature every ${(1 / trigger).toFixed(1)} spins on average (reels alone: 1 in ${(1 / natural).toFixed(0)})`);
  console.log(`level 2 reached in ${pct(math.chanceOfLevel2(sets.base, sets.fs1))} of features`);
  const features = Number((process.argv.find((a) => a.startsWith('--features=')) || '').split('=')[1]) || 300000;
  const sim = math.simulateFeatures(features, 11);
  console.log(`features (${features.toLocaleString('en')} simulated): average ${sim.average.toFixed(1)}x bet, give or take ${sim.stderr.toFixed(2)} | free spins return ${pct(sim.average * trigger)} | ${(sim.spins / features).toFixed(1)} spins | level 3 in ${pct(sim.reached[3] / features)} | biggest ${sim.biggest.toFixed(0)}x`);
  for (const level of [1, 2, 3]) {
    const p = sim.perLevel[level];
    console.log(`  level ${level}: ${(p.spins / features).toFixed(1)} spins per feature, ${pct(p.win / sim.win)} of the win, ${pct(p.hits / p.spins)} of spins win`);
  }
  for (const level of [1, 2, 3]) {
    const t = sim.byTop[level];
    console.log(`  ended at level ${level}: ${pct(t.features / features)} of features, average ${(t.win / t.features).toFixed(1)}x, ${pct(t.win / sim.win)} of the win, ${pct(t.small / t.features)} pay under 5x`);
  }
  if (process.argv.includes('--write')) {
    writeReelSets(sets);
    console.log('Saved server/game/reelsets.js');
  }
}
