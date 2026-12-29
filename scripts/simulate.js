'use strict';

// Measures the game in two separate parts, so each can be pinned down on its own.
//
//   node scripts/simulate.js base [spins]      base game only: paid spins, free spins
//                                              are counted when triggered but not played
//   node scripts/simulate.js fs [features]     free spins only: whole features, started
//                                              the way the base game starts them
//   node scripts/simulate.js [spins] [features]  both, then the total
//
// Free spins return = average feature win x chance of a trigger per spin. The trigger
// chance and the base line return are also computed exactly, for comparison.
// Runs are seeded, so the same command gives the same figures.

const config = require('../server/game/config');
const math = require('./lib/math');

const mathVersions = require('../server/game/mathVersions');

// --math=v2 measures that math version (default: the first).
const version = (process.argv.find((a) => a.startsWith('--math=')) || '').split('=')[1];
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const part = ['base', 'fs'].includes(args[0]) ? args.shift() : 'both';
const numbers = args.map(Number).filter((n) => n > 0);
const baseSpins = part === 'fs' ? 0 : numbers[0] || 5_000_000;
const features = part === 'base' ? 0 : (part === 'fs' ? numbers[0] : numbers[1]) || 2_000_000;

const pct = (x, digits = 2) => `${(x * 100).toFixed(digits)}%`;
const n = (x) => x.toLocaleString('en');
const sets = config.REEL_SETS;
const triggerChance = 1 / math.triggerGaps(version).mean;
const exactBase = math.baseReturn(version);
let baseReturn = exactBase;
let featureReturn = null;

if (baseSpins) {
  const t = Date.now();
  const sim = math.simulateBase(baseSpins, 5, version);
  baseReturn = exactBase;
  console.log(`BASE GAME ONLY  (${n(baseSpins)} paid spins, ${((Date.now() - t) / 1000).toFixed(0)} s)`);
  console.log(`  return            ${pct(sim.average)} simulated, give or take ${pct(sim.stderr)}   (exact: ${pct(exactBase)})`);
  console.log(`  winning spins     ${pct(sim.hits / baseSpins)}   biggest single spin ${sim.biggest.toFixed(0)}x`);
  console.log(`  free spins start  1 in ${(baseSpins / sim.triggers).toFixed(1)} spins simulated   (exact: 1 in ${(1 / triggerChance).toFixed(1)})`);
  console.log(`  two scatters, no trigger: 1 in ${(baseSpins / sim.twoScatters).toFixed(1)} spins`);
  const gaps = math.triggerGaps(version);
  const at = (x) => sim.gaps[Math.min(sim.gaps.length - 1, Math.floor(x * sim.gaps.length))];
  console.log(`  scatter-rich reels: drawn on ${pct(sim.richSpins / baseSpins)} of spins, start ${pct(sim.fromRich / sim.triggers, 1)} of features   (exact: ${pct(gaps.richSpins)}, ${pct(gaps.rich, 1)})`);
  console.log('  gap between features, in paid spins (simulated / exact):');
  for (const x of [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99]) {
    console.log(`    ${`${x * 100}%`.padStart(4)} of gaps are at most ${String(at(x)).padStart(3)} / ${String(gaps.quantile(x)).padStart(3)} spins`);
  }
  console.log(`    longest simulated ${sim.gaps[sim.gaps.length - 1]}`);
}

if (features) {
  const t = Date.now();
  const sim = math.simulateFeatures(features, 11, version);
  featureReturn = sim.average * triggerChance;
  const spread = sim.stderr * triggerChance;
  console.log(`${baseSpins ? '\n' : ''}FREE SPINS ONLY${version ? `, math ${version}` : ''}  (${n(features)} features, ${((Date.now() - t) / 1000).toFixed(0)} s)`);
  console.log(`  average feature   ${sim.average.toFixed(2)}x bet, give or take ${sim.stderr.toFixed(2)}`);
  console.log(`  median feature    ${sim.median.toFixed(1)}x bet   (a quarter pay under ${sim.quantile(0.25).toFixed(1)}x, a quarter over ${sim.quantile(0.75).toFixed(1)}x, 1 in 10 over ${sim.quantile(0.9).toFixed(1)}x)`);
  console.log(`  return            ${pct(featureReturn)}, give or take ${pct(spread)}   (average feature x trigger chance 1 in ${(1 / triggerChance).toFixed(1)})`);
  console.log(`  spins per feature ${(sim.spins / features).toFixed(1)} on average, longest ${sim.longest}`);
  console.log(`  level 2 reached   ${pct(sim.reached[2] / features)} of features${mathVersions.gemsFor(version) ? '' : `   (exact: ${pct(math.chanceOfLevel2(sets.base, sets.fs1))})`}`);
  console.log(`  level 3 reached   ${pct(sim.reached[3] / features)} of features`);
  console.log(`  win cap ${n(config.MAX_WIN)}x hit in ${n(sim.capped)} features (1 in ${sim.capped ? n(Math.round(features / sim.capped)) : 'none'})   biggest ${sim.biggest.toFixed(0)}x`);
  for (const level of [1, 2, 3]) {
    const p = sim.perLevel[level];
    const strips = mathVersions.stripsFor(version, level);
    const sticky = mathVersions.rulesFor(version, level).stickyWilds;
    const perSpin = (symbol) => strips.reduce((sum, strip) => sum + math.expectedInView(strip, symbol), 0).toFixed(2);
    console.log(`  level ${level}: ${(p.spins / features).toFixed(2)} spins per feature | ${pct(p.win / sim.win, 1)} of the feature win | ${pct(p.hits / p.spins, 1)} of spins win | landing per spin: ${sticky ? (p.wildsLanded / p.spins).toFixed(2) : perSpin('WILD')} wilds, ${perSpin('CASH')} multipliers`);
  }
  console.log('  features by win:');
  sim.bands.forEach(([from, count], i) => {
    const to = sim.bands[i + 1] ? `${sim.bands[i + 1][0]}x` : 'up';
    const label = from === 0 ? 'under 1x' : `${from}x to ${to}`;
    console.log(`    ${label.padEnd(16)} ${pct(count / features).padStart(7)}`);
  });
}

if (baseSpins && features) {
  console.log(`\nTOTAL RETURN  ${pct(baseReturn + featureReturn)}   (base ${pct(baseReturn)} exact + free spins ${pct(featureReturn)})`);
}
