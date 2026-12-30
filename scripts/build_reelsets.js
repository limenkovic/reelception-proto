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
// The reels are long, so that one scatter per reel makes a natural trigger rare.
const BASE = { J: 13, Q: 12, K: 12, A: 11, BOSS: 4, SOLDIER: 3, ARCHITECT: 3, HACKER: 3, AGENT: 2 };
const BASE_WILDS = [2, 3, 3, 1, 1];
const baseReel = (i) => ({ ...BASE, ...(i % 2 ? { J: BASE.J + 1 } : {}), WILD: BASE_WILDS[i] });

// Free spins. Levels 1 and 2 are built for how often they win: the first three reels
// are packed with two low symbols so that three of a kind (a small win) comes up
// often - K and A on level 1, the better paying pair, J and Q on level 2. On level 2
// reels 4 and 5 are an even mix, so longer wins stay rare; on level 1 they lean
// towards K and A too (TAIL_ONE), so wins run on to four and five of a kind.
const HIGH_ONE = { BOSS: 1, SOLDIER: 1, ARCHITECT: 1, HACKER: 1, AGENT: 1 };
const HIGH_FEW = { BOSS: 2, SOLDIER: 2, ARCHITECT: 2, HACKER: 1, AGENT: 1 };
const TAIL_ONE = { K: 16, A: 14, J: 3, Q: 2, BOSS: 2, SOLDIER: 2, ARCHITECT: 1, HACKER: 1, AGENT: 1 };
const EVEN = { J: 6, Q: 6, K: 6, A: 6, BOSS: 5, SOLDIER: 5, ARCHITECT: 4, HACKER: 4, AGENT: 3 };
// Level 3 keeps a mix where neighbouring reels match less often.
const LETTERS = { J: 8, Q: 8, K: 7, A: 7, BOSS: 4, SOLDIER: 4, ARCHITECT: 3, HACKER: 2, AGENT: 2 };
const PORTRAITS = { J: 4, Q: 4, K: 4, A: 4, BOSS: 7, SOLDIER: 6, ARCHITECT: 6, HACKER: 5, AGENT: 5 };

const DESIGN = {
  // Reels 2 and 4 carry one more J than the others. Wilds sit mostly on the first
  // three reels, where they do the most for the line return. One scatter per reel:
  // on their own these reels start free spins only about once in 1,200 spins.
  base: reels((i) => ({ ...baseReel(i), BONUS: 1 })),
  // The same reels with five scatters each, drawn now and then (config.RICH_REELS):
  // about 1 spin in 16 on them starts free spins and 1 in 5 shows two scatters.
  baseRich: reels((i) => ({ ...baseReel(i), BONUS: 5 })),
  // Level 1, the collector: about 2 spins in 3 win, with plenty of wilds on every reel. Three
  // scatters on every reel take about 4 features in 10 on to level 2.
  fs1: reels((i) => (i < 3
    ? { K: 18, A: 16, J: 4, Q: 2, ...HIGH_ONE, WILD: at([3, 4, 4])(i), BONUS: 3 }
    : { ...TAIL_ONE, WILD: 3, BONUS: 3, CASH: 1 })),
  // Level 2: about a quarter of the spins win. Multiplier symbols on every reel, one in
  // view per spin on average.
  fs2: reels((i) => (i < 3
    ? { J: 11, Q: 10, K: 7, A: 6, ...HIGH_FEW, WILD: at([0, 0, 2])(i), CASH: at([3, 3, 3])(i), BONUS: at([3, 0, 3])(i) }
    : { ...EVEN, WILD: at([0, 0, 0, 1, 0])(i), CASH: at([0, 0, 0, 3, 4])(i), BONUS: at([0, 0, 0, 0, 3])(i) })),
  // Level 3: no wilds on the strips; they land by chance per reel (FREE_SPINS.rules[3]
  // in the config). Neighbouring reels use different mixes, so they match less often.
  fs3: reels((i) => ({ ...(i % 2 ? PORTRAITS : LETTERS), BONUS: at([0, 0, 1, 0, 0])(i) })),
  // Math version 2 swaps the mechanics of levels 2 and 3 (server/game/mathVersions.js).
  // The symbol mix follows the mechanic, the scatters stay where the level has them.
  // Level 2, sticky wilds: the level 3 mix with scatters on reels 1, 3 and 5.
  fs2b: reels((i) => ({ ...(i % 2 ? PORTRAITS : LETTERS), BONUS: at([3, 0, 3, 0, 3])(i) })),
  // Level 3, persistent multiplier: the level 2 mix with one scatter on reel 3 and
  // slightly fewer multiplier symbols (0.8 to 0.9 in view per spin).
  fs3b: reels((i) => (i < 3
    ? { J: 11, Q: 10, K: 7, A: 6, ...HIGH_FEW, WILD: at([0, 0, 2])(i), CASH: at([3, 3, 3])(i), BONUS: at([0, 0, 1])(i) }
    : { ...EVEN, WILD: at([0, 0, 0, 1, 0])(i), CASH: at([0, 0, 0, 2, 2])(i) })),
};

// Gem versions (math versions 3 and 4). The base game keeps its reels, with the SILVER
// gem in place of BONUS. Free spins: the same reels with the BONUS scatters taken off
// and gems on reel 5 only. `gems` is what reel 5 carries; one gem on a reel of
// about 50 symbols is in view on roughly 6% of spins.
const onReelFive = (design, gems) => design.map((counts, i) => {
  const { BONUS, ...rest } = counts;
  return i === 4 ? { ...rest, ...gems } : rest;
});
const withSilver = (design) => design.map(({ BONUS, ...rest }) => ({ ...rest, SILVER: BONUS }));
const UPPER_GEMS = { GOLD: 1, DIAMOND: 1, EMERALD: 1 };
Object.assign(DESIGN, {
  // Base game: the ordinary and the rich reels, with silver as the scatter.
  baseG: withSilver(DESIGN.base),
  baseRichG: withSilver(DESIGN.baseRich),
  // Level 1: gold adds spins here, diamond opens level 2. No emerald.
  fs1g: onReelFive(DESIGN.fs1, { GOLD: 1, DIAMOND: 1 }),
  // Levels 2 and 3, mechanics as version 1 (fs2g, fs3g) and swapped as version 2.
  fs2g: onReelFive(DESIGN.fs2, UPPER_GEMS),
  fs3g: onReelFive(DESIGN.fs3, UPPER_GEMS),
  fs2gb: onReelFive(DESIGN.fs2b, UPPER_GEMS),
  fs3gb: onReelFive(DESIGN.fs3b, UPPER_GEMS),
});

// Freeze versions (math versions 5 and 6). A gem freezes one kind of symbol from the
// board - wilds or multipliers - so each level is rich in what the gem that leads on
// from it freezes: level 1 in the level 2 feature, level 2 in the level 3 feature,
// level 3 in both. RICH symbols of a kind on every reel put about 1.5 in view per
// spin: none on roughly 1 spin in 6, one or two most often, three or more now and
// then. The other kind is kept at FEW per reel.
// The gems' frequency sets what a feature is worth: `pad` symbols more (or fewer) of
// the commonest symbol on reel 5 make the gems rarer (or more frequent).
const FREEZE_GEMS = 2;
const RICH = 5;
const FEW = 2;
const FREEZE_SYMBOL = { wilds: 'WILD', multipliers: 'CASH' };
const padReelFive = (design, pad) => design.map((counts, i) => {
  if (i !== 4 || !pad) return counts;
  const [most] = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
  return { ...counts, [most]: counts[most] + pad };
});
// Level 1 is the entry stage and pays little: a mix where neighbouring reels seldom
// match, and its wilds sit on the last reels, where they do least for the line wins.
// Levels 2 and 3 are where a feature collects: the level 1 mix of the other versions,
// which wins often, so what has been frozen gets used.
// `two` and `three` are what the level 2 and level 3 gems freeze.
const ENTRY_WILDS = { [RICH]: [2, 4, 6, 7, 7], [FEW]: [1, 2, 2, 2, 2] };
function freezeSets(suffix, two, three, pad, auto = false) {
  const other = (kind) => (kind === 'wilds' ? 'multipliers' : 'wilds');
  const kinds = (rich, few) => ({ [FREEZE_SYMBOL[rich]]: RICH, [FREEZE_SYMBOL[other(rich)]]: few });
  const level = (mix, counts, gems) => padReelFive(reels((i) => {
    const { BONUS, WILD, CASH, ...symbols } = mix[i];
    const own = typeof counts === 'function' ? counts(i) : counts;
    return { ...symbols, ...own, ...(i === 4 ? gems : {}) };
  }), pad);
  // The gem that freezes again on its own level (diamond on 2, emerald on 3) has one more.
  const upper = (again) => ({ GOLD: FREEZE_GEMS, DIAMOND: FREEZE_GEMS, EMERALD: FREEZE_GEMS, [again]: FREEZE_GEMS + 1 });
  const entry = (i) => { const k = kinds(two, FEW); return { ...k, WILD: ENTRY_WILDS[k.WILD][i] }; };
  // Auto-freeze versions: gold, and one emerald on levels 1 and 2 that opens the next.
  if (auto) {
    return {
      [`fs1${suffix}`]: level(DESIGN.fs2, entry, { GOLD: 1, EMERALD: FREEZE_GEMS }),
      [`fs2${suffix}`]: level(DESIGN.fs2, kinds(three, FEW), { GOLD: FREEZE_GEMS, EMERALD: FREEZE_GEMS }),
      [`fs3${suffix}`]: level(DESIGN.fs2, kinds(three, RICH - 1), { GOLD: 1 }),
    };
  }
  return {
    [`fs1${suffix}`]: level(DESIGN.fs2, entry, { GOLD: FREEZE_GEMS - 1, DIAMOND: FREEZE_GEMS }),
    [`fs2${suffix}`]: level(DESIGN.fs2, kinds(three, FEW), upper('DIAMOND')),
    // Level 3 is short: one gold fewer, so it is seldom extended.
    [`fs3${suffix}`]: level(DESIGN.fs2, kinds(three, RICH - 1), { ...upper('EMERALD'), GOLD: FREEZE_GEMS - 1 }),
  };
}
const PAD_V5 = 6;
const PAD_V6 = 0;
Object.assign(DESIGN, freezeSets('h', 'multipliers', 'wilds', PAD_V5), freezeSets('i', 'wilds', 'multipliers', PAD_V6),
  freezeSets('j', 'multipliers', 'wilds', 0, true), freezeSets('k', 'wilds', 'multipliers', 0, true));

// Version 9: wilds and multipliers on every level, one emerald kind on levels 1 and 2.
const bothLevel = (wilds, cash, gems) => reels((i) => {
  const { BONUS, WILD, CASH, ...symbols } = DESIGN.fs2[i];
  return { ...symbols, WILD: wilds[i], CASH: cash, ...(i === 4 ? gems : {}) };
});
Object.assign(DESIGN, {
  fs1l: bothLevel([1, 2, 3, 3, 3], 3, { EMERALD: FREEZE_GEMS }),
  fs2l: bothLevel([3, 3, 3, 3, 3], 3, { EMERALD: FREEZE_GEMS }),
  fs3l: bothLevel([4, 4, 4, 4, 4], 4, {}),
});


const SEEDS = {
  base: 1000, baseRich: 1500, fs1: 2000, fs2: 3000, fs3: 4000, fs2b: 5000, fs3b: 6000,
  baseG: 1000, baseRichG: 1500, fs1g: 2000, fs2g: 3000, fs3g: 4000, fs2gb: 5000, fs3gb: 6000,
  fs1h: 2100, fs2h: 3100, fs3h: 4100, fs1i: 2100, fs2i: 3100, fs3i: 4100,
  fs1j: 2200, fs2j: 3200, fs3j: 4200, fs1k: 2200, fs2k: 3200, fs3k: 4200, fs1l: 2300, fs2l: 3300, fs3l: 4300,
};

function build() {
  const sets = {};
  for (const mode of Object.keys(DESIGN)) sets[mode] = buildSet(DESIGN[mode], SEEDS[mode]);
  return sets;
}

module.exports = { DESIGN, build };

if (require.main === module) {
  const sets = build();
  for (const mode of Object.keys(sets)) config.REEL_SETS[mode] = sets[mode]; // measure the new sets
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const perSpin = (mode, symbol) => sets[mode].reduce((sum, strip) => sum + math.expectedInView(strip, symbol), 0).toFixed(2);
  for (const mode of Object.keys(sets)) {
    const line = math.lineReturn(sets[mode]);
    console.log(`${mode.padEnd(8)} lengths ${sets[mode].map((s) => s.length).join(',')} | line return ${pct(line.rtp)} | spins that win ${pct(math.spinHitRate(sets[mode], 100000))} | per spin: wilds ${perSpin(mode, 'WILD')}, multipliers ${perSpin(mode, 'CASH')}, scatters ${perSpin(mode, 'BONUS')}`);
  }
  const gaps = math.triggerGaps();
  const trigger = 1 / gaps.mean;
  const hp = ['BOSS', 'SOLDIER', 'ARCHITECT', 'HACKER', 'AGENT'];
  const flat = sets.base.flat();
  const natural = Object.values(math.naturalTriggerChances(sets.base)).reduce((a, b) => a + b, 0);
  const onRich = Object.values(math.naturalTriggerChances(sets.baseRich)).reduce((a, b) => a + b, 0);
  console.log(`base  return ${pct(math.baseReturn())} over both reel sets | high paying share ${pct(flat.filter((s) => hp.includes(s)).length / flat.length)}`);
  console.log(`base  feature every ${gaps.mean.toFixed(1)} spins on average | base reels alone 1 in ${(1 / natural).toFixed(0)}, rich reels ${pct(onRich)} | ${pct(gaps.rich)} of features start from the rich reels, drawn on ${pct(gaps.richSpins)} of spins`);
  console.log(`base  two scatters without a trigger: 1 in ${(1 / gaps.twoScatters).toFixed(1)} spins | gaps: 10% under ${gaps.quantile(0.1)}, half between ${gaps.quantile(0.25)} and ${gaps.quantile(0.75)}, 10% over ${gaps.quantile(0.9)}, 1% over ${gaps.quantile(0.99)}`);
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
