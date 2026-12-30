import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBatch } from '../api/economics.js';
import { demoOffer, economics } from '../dist/model.js';

const input = demoOffer().economics;
test('API preserves order, local calculations and capacity constraints', () => {
  const [a,b] = evaluateBatch([input, {...input, capacity:0, projectedWins:1}]);
  assert.equal(a.contribution, economics(input).contribution);
  assert.equal(b.capacityFits, false);
  assert.equal(b.ready, false);
});
test('rejects malformed or oversized batches', () => {
  for (const rows of [[], Array(101).fill(input), [{}], [{...input, months:1.5}], [{...input, price:-1}], [{...input, name:'x'}]]) {
    assert.throws(() => evaluateBatch(rows));
  }
});
