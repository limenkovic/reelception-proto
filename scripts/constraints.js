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
const triggerChance = () => Object.values(math.triggerChances(sets.base)).reduce((a, b) => a + b, 0);
const HIGH = ['BOSS', 'SOLDIER', 'ARCHITECT', 'HACKER', 'AGENT'];

// `slow` constraints need a simulation; they run from the command line but not in the
// tests. The simulation is seeded, so the figure is the same on every run.
const SIM_FEATURES = 2_000_000;

const CONSTRAINTS = [
  {
    id: 'base-trigger-frequency',
    text: 'Base game: free spins trigger on average once every 100 to 120 spins',
    measure() {
      const every = 1 / triggerChance();
      return { ok: every >= 100 && every <= 120, value: `1 in ${every.toFixed(1)} spins` };
    },
  },
  {
    id: 'trigger-consistency',
    text: 'Base game: gaps between features are even - at most 10% under 25 spins, none over 220',
    measure() {
      const gaps = math.triggerGaps(sets.base);
      const short = gaps.within(24);
      return {
        ok: short <= 0.10 && config.TRIGGER_GUARANTEE.to <= 220,
        value: `${pct(short)} of gaps under 25 spins, longest possible ${config.TRIGGER_GUARANTEE.to}, half between ${gaps.quantile(0.25)} and ${gaps.quantile(0.75)}`,
      };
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
    text: 'Base game returns 60% (59.5% to 60.5%)',
    measure() {
      const { rtp } = math.lineReturn(sets.base);
      return { ok: rtp >= 0.595 && rtp <= 0.605, value: pct(rtp) };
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
    text: 'Level 3: one wild lands per spin on average (0.95 to 1.05)',
    measure() {
      const value = perSpin('fs3', config.WILD);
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
    text: 'Free spins return 35% (34% to 36%)',
    measure() {
      const sim = math.simulateFeatures(SIM_FEATURES, 11);
      const value = sim.average * triggerChance();
      return {
        ok: value >= 0.34 && value <= 0.36,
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
