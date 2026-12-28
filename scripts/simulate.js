'use strict';

// Monte Carlo of the whole game including free spins. Usage: node scripts/simulate.js [rounds]
// A round is one paid spin plus any free spins it leads to.

const config = require('../server/game/config');
const engine = require('../server/game/engine');
const freeSpins = require('../server/game/freeSpins');

const rounds = Number(process.argv[2]) || 2_000_000;
const bet = config.PAYLINES.length; // line bet of 1
const rng = (max) => Math.floor(Math.random() * max); // speed over crypto strength here

let baseWin = 0;
let featureWin = 0;
let triggers = 0;
let freeSpinCount = 0;
const reached = {};
let longest = 0;

for (let i = 0; i < rounds; i++) {
  const round = engine.playRound(bet, rng);
  baseWin += round.totalWin;
  let state = freeSpins.afterBaseSpin(round.scatters.count, bet).freeSpins;
  if (!state) continue;

  triggers++;
  let spins = 0;
  let topLevel = 1;
  while (state) {
    const level = freeSpins.currentLevel(state);
    topLevel = Math.max(topLevel, level);
    const spin = freeSpins.playFreeSpin(state, rng);
    featureWin += spin.totalWin;
    spins++;
    state = spin.freeSpins;
  }
  freeSpinCount += spins;
  longest = Math.max(longest, spins);
  for (let level = 1; level <= topLevel; level++) reached[level] = (reached[level] || 0) + 1;
}

const wagered = rounds * bet;
const pct = (x) => `${(x * 100).toFixed(2)}%`;
console.log(`Rounds: ${rounds.toLocaleString()}`);
console.log(`RTP total: ${pct((baseWin + featureWin) / wagered)}  (base ${pct(baseWin / wagered)}, free spins ${pct(featureWin / wagered)})`);
console.log(`Free spins trigger: 1 in ${(rounds / triggers).toFixed(0)} spins`);
console.log(`Average free spins per feature: ${(freeSpinCount / triggers).toFixed(1)} (longest ${longest})`);
console.log(`Average feature win: ${(featureWin / triggers / bet).toFixed(1)}x bet`);
for (const level of Object.keys(reached)) {
  console.log(`Features reaching level ${level}: ${pct(reached[level] / triggers)}`);
}
