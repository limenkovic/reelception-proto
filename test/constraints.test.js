'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkAll } = require('../scripts/constraints');

for (const result of checkAll()) {
  test(`design constraint: ${result.text}`, () => {
    assert.ok(result.ok, `not met, now ${result.value}`);
  });
}
