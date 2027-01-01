'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/game/config');
const tuning = require('../server/tuning');

test('a pushed parameter set changes the paytable and the spins awarded', () => {
  const before = tuning.liveParams();
  const params = JSON.parse(JSON.stringify(before));
  params.paytable.J[3] = 7;
  params.spins = { base: { 3: 8, 4: 11, 5: 14 }, level2: 4, level3: 2 };
  tuning.push(tuning.cleanParams(params));
  assert.equal(config.PAYTABLE.J[3], 7);
  assert.deepEqual(config.FREE_SPINS.awards, { 3: 8, 4: 11, 5: 14 });
  assert.deepEqual(config.FREE_SPINS.levelSpins, { 2: 4, 3: 2 });
  tuning.push(before);
  assert.deepEqual(tuning.liveParams(), before);
});

test('bad parameter sets are refused', () => {
  const params = tuning.liveParams();
  assert.equal(tuning.cleanParams({ paytable: params.paytable }), null);
  assert.equal(tuning.cleanParams({ ...params, spins: { ...params.spins, level2: 0 } }), null);
  assert.equal(tuning.cleanParams({ ...params, spins: { ...params.spins, level3: 2.5 } }), null);
});
