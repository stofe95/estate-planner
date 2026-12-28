const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculate,
  ontario2026CombinedBrackets,
  migrateSavedInputs
} = require('./planner.js');

const brackets = [{ threshold: 0, rate: 10 }, { threshold: 50000, rate: 30 }];
const example = { savings: 100000, age: 64, deathAge: 65, income: 25000, brackets };

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${actual} is not close to ${expected}`);
}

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
  assert.deepEqual(result.balances.map(b => [b.planned, b.death]), [[100000, 100000], [50000, 100000], [0, 0]]);
  assert.equal(result.plannedWithdrawals, 100000);
  assert.equal(result.deathWithdrawal, 100000);
  assert.equal(result.plannedProceeds, 80000);
  assert.equal(result.deathProceeds, 75000);
  assert.deepEqual(calculate({ ...example, annualReturn: 0 }), result);
});

test('compounds returns before withdrawals and compares actual proceeds', () => {
  const result = calculate({ ...example, annualReturn: 10 });
  near(result.annualWithdrawal, 100000 * 1.1 * 1.1 / 2.1);
  near(result.balances[1].planned, 110000 - result.annualWithdrawal);
  near(result.balances[1].death, 110000);
  near(result.deathWithdrawal, 121000);
  near(result.plannedWithdrawals, result.annualWithdrawal * 2);
  near(result.plannedTax, (25000 * 0.1 + (result.annualWithdrawal - 25000) * 0.3) * 2);
  near(result.deathTax, 25000 * 0.1 + 96000 * 0.3);
  near(result.plannedProceeds, result.plannedWithdrawals - result.plannedTax);
  near(result.deathProceeds, result.deathWithdrawal - result.deathTax);
  near(result.plannedDistribution.reduce((sum, bracket) => sum + bracket.amount, 0), result.plannedWithdrawals);
  assert.deepEqual(result.balances.map(point => point.age), [64, 64, 65]);
  assert.equal(result.balances[2].planned, 0);
  assert.equal(result.balances[2].death, 0);
});

test('handles losses, total loss, and a single year of growth', () => {
  const loss = calculate({ ...example, annualReturn: -10 });
  near(loss.annualWithdrawal, 100000 * 0.9 * 0.9 / 1.9);
  near(loss.balances[1].planned, 90000 - loss.annualWithdrawal);
  near(loss.deathWithdrawal, 81000);
  const totalLoss = calculate({ ...example, annualReturn: -100 });
  assert.equal(totalLoss.plannedWithdrawals, 0);
  assert.equal(totalLoss.deathWithdrawal, 0);
  assert.deepEqual(totalLoss.balances.map(point => point.planned), [100000, 0, 0]);
  const single = calculate({ ...example, deathAge: example.age, annualReturn: 10 });
  near(single.annualWithdrawal, 110000);
  near(single.deathWithdrawal, 110000);
  near(single.plannedTax, single.deathTax);
});

test('keeps projected balances stable for extreme and near-zero returns', () => {
  const long = { ...example, age: 0, deathAge: 120, annualReturn: 100 };
  const result = calculate(long);
  near(result.balances[1].planned, 100000);
  near(result.balances[120].planned, 50000);
  assert.equal(result.balances[121].planned, 0);
  assert.ok(result.balances.every(point => Number.isFinite(point.planned) && Number.isFinite(point.death)));
  const nearZero = calculate({ ...example, annualReturn: 1e-10 });
  near(nearZero.annualWithdrawal, 50000);
  near(nearZero.balances[1].planned, 50000);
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

test('provides progressive 2026 federal plus Ontario combined brackets', () => {
  const brackets = ontario2026CombinedBrackets();
  assert.equal(brackets[0].threshold, 0);
  assert.ok(brackets.length > 5);
  assert.ok(brackets.every((bracket, i) =>
    i === 0 || bracket.threshold > brackets[i - 1].threshold));
  assert.ok(brackets.every((bracket, i) =>
    i === 0 || bracket.rate >= brackets[i - 1].rate));
  assert.ok(brackets.some(bracket => bracket.threshold >= 258482));
  const firstSurtax = brackets.find(bracket =>
    bracket.threshold > 82000 && bracket.threshold < 84000);
  const secondSurtax = brackets.find(bracket =>
    bracket.threshold > 98000 && bracket.threshold < 100000);
  near(firstSurtax.rate, 31.48);
  near(secondSurtax.rate, 34.774);
});

test('migrates legacy federal brackets but preserves custom brackets', () => {
  const defaults = {
    ...example,
    brackets: ontario2026CombinedBrackets()
  };
  const legacy = {
    ...example,
    brackets: [
      { threshold: 0, rate: 15 },
      { threshold: 55867, rate: 20.5 },
      { threshold: 111733, rate: 26 },
      { threshold: 173205, rate: 29 },
      { threshold: 246752, rate: 33 }
    ]
  };
  const migrated = migrateSavedInputs(legacy, defaults);
  assert.deepEqual(migrated.brackets, defaults.brackets);

  const custom = {
    ...example,
    brackets: [{ threshold: 0, rate: 12 }, { threshold: 50000, rate: 25 }]
  };
  assert.deepEqual(migrateSavedInputs(custom, defaults).brackets, custom.brackets);
});

test('rejects invalid ages, amounts and non-progressive brackets', () => {
  for (const changes of [
    { age: 66 }, { age: 64.5 }, { deathAge: 121 }, { savings: -1 }, { income: NaN },
    { annualReturn: -101 }, { annualReturn: 101 }, { annualReturn: NaN }, { annualReturn: null },
    { brackets: [] }, { brackets: [{ threshold: 1, rate: 10 }] },
    { brackets: [{ threshold: 0, rate: 10 }, { threshold: 0, rate: 20 }] },
    { brackets: [{ threshold: 0, rate: 30 }, { threshold: 100, rate: 20 }] },
    { brackets: [{ threshold: 0, rate: 101 }] }
  ]) {
    assert.throws(() => calculate({ ...example, ...changes }));
  }
});
