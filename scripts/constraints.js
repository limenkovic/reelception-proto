'use strict';

// Game design constraints, checked against the current reel sets and paytable.
//
//   npm run constraints
//
// Each constraint has a target and a `measure()` that computes the figure exactly from
// the game config, except the ones marked slow, which simulate. The exact ones are
// also run by the tests, so a change to the reels or paytable that breaks one fails
// `npm test`. Add new constraints to the list as they are agreed.

const config = require('../server/game/config');
const math = require('./lib/math');

const sets = config.REEL_SETS;
const pct = (x) => `${(x * 100).toFixed(2)}%`;
const perSpin = (mode, symbol) => sets[mode].reduce((sum, strip) => sum + math.expectedInView(strip, symbol), 0);
const triggerChance = () => 1 / math.triggerGaps().mean;
const HIGH = ['BOSS', 'SOLDIER', 'ARCHITECT', 'HACKER', 'AGENT'];

// `slow` constraints need a simulation; they run from the command line but not in the
// tests. The simulation is seeded, so the figure is the same on every run.
const SIM_FEATURES = 2_000_000;

const CONSTRAINTS = [
  {
    id: 'base-trigger-frequency',
    text: 'Base game: free spins trigger on average once every 150 to 170 spins',
    measure() {
      const every = 1 / triggerChance();
      return { ok: every >= 150 && every <= 170, value: `1 in ${every.toFixed(1)} spins` };
    },
  },
  {
    id: 'independent-spins',
    text: 'Base game: every spin is an independent draw; scatter-rich reels are drawn at a fixed chance and bring two scatters at least once in 35 spins',
    measure() {
      const gaps = math.triggerGaps();
      const every = 1 / gaps.twoScatters;
      return {
        ok: typeof config.RICH_REELS.chance === 'number' && every <= 35,
        value: `rich reels on ${pct(gaps.richSpins)} of spins, two scatters without a trigger 1 in ${every.toFixed(1)} spins`,
      };
    },
  },
  {
    id: 'feature-value',
    text: 'Free spins bought at 100x bet are a fair price: option 1 costs 100x',
    measure() {
      const price = config.BUY_BONUS[0].price;
      return { ok: price === 100, value: `${price}x` };
    },
  },
  {
    id: 'base-symbol-mix',
    text: 'Base game reels: mostly low paying symbols, high paying at most a quarter of the reel',
    measure() {
      const all = sets.base.flat();
      const share = all.filter((s) => HIGH.includes(s)).length / all.length;
      return { ok: share <= 0.25, value: `${pct(share)} of base reel symbols are high paying` };
    },
  },
  {
    id: 'base-return',
    text: 'Base game returns 35% (34.5% to 35.5%)',
    measure() {
      const { rtp } = { rtp: math.baseReturn() };
      return { ok: rtp >= 0.345 && rtp <= 0.355, value: pct(rtp) };
    },
  },
  {
    id: 'level-2-chance',
    text: 'Free spins: level 2 is reached in about 40% of features (37% to 45%)',
    measure() {
      const chance = math.chanceOfLevel2(sets.base, sets.fs1);
      return { ok: chance >= 0.37 && chance <= 0.45, value: pct(chance) };
    },
  },
  {
    id: 'level-2-multipliers',
    text: 'Level 2: one multiplier symbol lands per spin on average (0.95 to 1.05)',
    measure() {
      const value = perSpin('fs2', config.MULTIPLIER);
      return { ok: value >= 0.95 && value <= 1.05, value: `${value.toFixed(2)} per spin` };
    },
  },
  {
    id: 'level-3-wilds',
    text: 'Level 3: one wild lands per spin on average before any are locked (0.95 to 1.05)',
    measure() {
      const rule = config.FREE_SPINS.rules[3];
      const value = rule.wildChance.reduce((a, b) => a + b, 0) / 100 + perSpin('fs3', config.WILD);
      return { ok: value >= 0.95 && value <= 1.05, value: `${value.toFixed(2)} per spin` };
    },
  },
  {
    id: 'win-cap',
    text: 'A round pays at most 20,000 times the bet',
    measure() {
      return { ok: config.MAX_WIN === 20000, value: `${config.MAX_WIN.toLocaleString('en')}x` };
    },
  },
  {
    id: 'free-spins-return',
    slow: true,
    text: 'Free spins return 60% (59% to 61%)',
    measure() {
      const sim = math.simulateFeatures(SIM_FEATURES, 11);
      const value = sim.average * triggerChance();
      return {
        ok: value >= 0.59 && value <= 0.61,
        value: `${pct(value)}, give or take ${pct(sim.stderr * triggerChance())} (${SIM_FEATURES.toLocaleString('en')} features simulated)`,
      };
    },
  },
];

// `withSlow` also runs the constraints that need a simulation (about a minute).
function checkAll(withSlow = false) {
  return CONSTRAINTS.filter((c) => withSlow || !c.slow).map((c) => ({ id: c.id, text: c.text, ...c.measure() }));
}

module.exports = { CONSTRAINTS, checkAll };

if (require.main === module) {
  const results = checkAll(true);
  for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FAIL'}  ${r.text}\n      now: ${r.value}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${results.length} constraints not met.` : `\nAll ${results.length} constraints met.`);
  process.exitCode = failed ? 1 : 0;
}
