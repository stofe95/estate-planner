const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate } = require('./planner.js');

const brackets = [{ threshold: 0, rate: 10 }, { threshold: 50000, rate: 30 }];
const example = { savings: 100000, age: 64, deathAge: 65, income: 25000, brackets };

test('compares equal annual withdrawals with all income at death', () => {
  const result = calculate(example);
  assert.equal(result.years, 2);
  assert.equal(result.annualWithdrawal, 50000);
  assert.equal(result.annualTax, 10000);
  assert.equal(result.plannedTax, 20000);
  assert.equal(result.deathTax, 25000);
  assert.equal(result.taxSaved, 5000);
  assert.deepEqual(result.annualDistribution.map(b => b.amount), [25000, 25000]);
  assert.deepEqual(result.deathDistribution.map(b => b.amount), [25000, 75000]);
});

test('handles a single year and no savings', () => {
  const oneYear = calculate({ ...example, deathAge: example.age });
  assert.equal(oneYear.taxSaved, 0);
  assert.equal(oneYear.plannedTax, oneYear.deathTax);
  const empty = calculate({ ...example, savings: 0 });
  assert.equal(empty.plannedTax, 0);
  assert.deepEqual(empty.deathDistribution.map(b => b.amount), [0, 0]);
});

test('accounts for other income already above a bracket', () => {
  const result = calculate({ ...example, income: 75000 });
  assert.deepEqual(result.annualDistribution.map(b => b.amount), [0, 50000]);
  assert.equal(result.plannedTax, 30000);
});

test('rejects invalid ages, amounts and non-progressive brackets', () => {
  for (const changes of [
    { age: 66 }, { age: 64.5 }, { deathAge: 121 }, { savings: -1 }, { income: NaN },
    { brackets: [] }, { brackets: [{ threshold: 1, rate: 10 }] },
    { brackets: [{ threshold: 0, rate: 10 }, { threshold: 0, rate: 20 }] },
    { brackets: [{ threshold: 0, rate: 30 }, { threshold: 100, rate: 20 }] },
    { brackets: [{ threshold: 0, rate: 101 }] }
  ]) {
    assert.throws(() => calculate({ ...example, ...changes }));
  }
});
