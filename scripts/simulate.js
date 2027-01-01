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

const math = require('./lib/math');

const args = process.argv.slice(2);
const part = ['base', 'fs'].includes(args[0]) ? args.shift() : 'both';
const numbers = args.map(Number).filter((n) => n > 0);
const baseSpins = part === 'fs' ? 0 : numbers[0] || 2_000_000;
const features = part === 'base' ? 0 : (part === 'fs' ? numbers[0] : numbers[1]) || 500_000;

const pct = (x, digits = 2) => `${(x * 100).toFixed(digits)}%`;
const n = (x) => x.toLocaleString('en');
const gaps = math.triggerGaps();
const triggerChance = 1 / gaps.mean;
const exactBase = math.baseReturn();
let featureReturn = null;

if (baseSpins) {
  const t = Date.now();
  const sim = math.simulateBase(baseSpins, 5);
  console.log(`BASE GAME ONLY  (${n(baseSpins)} paid spins, ${((Date.now() - t) / 1000).toFixed(0)} s)`);
  console.log(`  return            ${pct(sim.average)} simulated, give or take ${pct(sim.stderr)}   (exact: ${pct(exactBase)})`);
  console.log(`  winning spins     ${pct(sim.hits / baseSpins)}   biggest single spin ${sim.biggest.toFixed(0)}x`);
  console.log(`  free spins start  1 in ${(baseSpins / sim.triggers).toFixed(1)} spins simulated   (exact: 1 in ${gaps.mean.toFixed(1)})`);
  console.log(`  two scatters, no trigger: 1 in ${(baseSpins / sim.twoScatters).toFixed(1)} spins`);
  console.log(`  scatter-rich reels: drawn on ${pct(sim.richSpins / baseSpins)} of spins, start ${pct(sim.fromRich / sim.triggers, 1)} of features`);
}

if (features) {
  const t = Date.now();
  const sim = math.simulateFeatures(features, 11);
  featureReturn = sim.average * triggerChance;
  console.log(`${baseSpins ? '\n' : ''}FREE SPINS ONLY  (${n(features)} features, ${((Date.now() - t) / 1000).toFixed(0)} s)`);
  console.log(`  average feature   ${sim.average.toFixed(2)}x bet, give or take ${sim.stderr.toFixed(2)}`);
  console.log(`  median feature    ${sim.median.toFixed(1)}x bet   (a quarter pay under ${sim.quantile(0.25).toFixed(1)}x, a quarter over ${sim.quantile(0.75).toFixed(1)}x, 1 in 10 over ${sim.quantile(0.9).toFixed(1)}x)`);
  console.log(`  return            ${pct(featureReturn)}, give or take ${pct(sim.stderr * triggerChance)}   (average feature x trigger chance 1 in ${gaps.mean.toFixed(1)})`);
  console.log(`  spins per feature ${(sim.spins / features).toFixed(1)} on average, longest ${sim.longest}`);
  console.log(`  level 2 reached   ${pct(sim.reached[2] / features)} of features`);
  console.log(`  level 3 reached   ${pct(sim.reached[3] / features)} of features`);
  console.log(`  win cap hit in ${n(sim.capped)} features${sim.capped ? ` (1 in ${n(Math.round(features / sim.capped))})` : ''}   biggest ${sim.biggest.toFixed(0)}x`);
  for (const level of [1, 2, 3]) {
    const p = sim.perLevel[level];
    if (!p.spins) continue;
    console.log(`  level ${level}: ${(p.spins / features).toFixed(2)} spins per feature | ${pct(p.win / sim.win, 1)} of the feature win | ${pct(p.hits / p.spins, 1)} of spins win | landing per spin: ${(p.wildsLanded / p.spins).toFixed(2)} wilds, ${(p.cash / p.spins).toFixed(2)} multipliers`);
  }
}

if (featureReturn !== null && baseSpins) {
  console.log(`\nTOTAL RETURN  ${pct(exactBase + featureReturn)}   (base ${pct(exactBase)} exact + free spins ${pct(featureReturn)})`);
}
