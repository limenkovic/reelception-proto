'use strict';

// What each buy bonus option is worth: plays bought features and prints the average
// and median payout, the fair price at a target return, and what the configured
// price returns. The payout includes the line win of the buying spin.
//
//   node scripts/buy_value.js [features per option] [target return, default 0.95] [--math=v2]

const config = require('../server/game/config');
const freeSpins = require('../server/game/freeSpins');
const math = require('./lib/math');

const numbers = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const N = Number(numbers[0]) || 500000;
const target = Number(numbers[1]) || 0.95;
const version = (process.argv.find((a) => a.startsWith('--math=')) || '').split('=')[1];
const bet = config.PAYLINES.length * 10;

function value(option, features = N, seed = 21, version = undefined) {
  const rng = math.seededRng(seed + option.id);
  const wins = new Float32Array(features);
  let sum = 0;
  let sq = 0;
  let capped = 0;
  for (let i = 0; i < features; i++) {
    const round = freeSpins.triggerRound(bet, rng, version, option.scatters);
    let state = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin, option.guarantee, rng, version).freeSpins;
    let win = round.totalWin / bet;
    while (state) {
      const spin = freeSpins.playFreeSpin(state, rng);
      win += spin.totalWin / bet;
      if (spin.feature && spin.feature.capped) capped++;
      state = spin.freeSpins;
    }
    wins[i] = win;
    sum += win;
    sq += win * win;
  }
  wins.sort();
  const average = sum / features;
  const sd = Math.sqrt(sq / features - average ** 2);
  return { average, sd, stderr: sd / Math.sqrt(features), median: wins[Math.floor(features / 2)], capped };
}

module.exports = { value };

if (require.main === module) {
  for (const option of require('../server/game/mathVersions').buyBonus(version)) {
    const v = value(option, N, 21, version);
    console.log(`${option.id}. ${option.name.padEnd(20)} average ${v.average.toFixed(1)}x (give or take ${v.stderr.toFixed(1)}) | median ${v.median.toFixed(1)}x | deviation ${v.sd.toFixed(0)}x | cap hit ${v.capped ? `1 in ${Math.round(N / v.capped).toLocaleString('en')}` : 'never'} | fair price at ${target * 100}%: ${(v.average / target).toFixed(0)}x | price ${option.price}x returns ${((v.average / option.price) * 100).toFixed(1)}%`);
  }
}
