(function (root, factory) {
  const planner = factory();
  if (typeof module === 'object' && module.exports) module.exports = planner;
  else root.RRSPPlanner = planner;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function validate({ savings, age, deathAge, income, brackets }) {
    if (!Number.isFinite(savings) || savings < 0 || savings > 1e12 ||
        !Number.isFinite(income) || income < 0 || income > 1e12) {
      throw new Error('Enter savings and other income between $0 and $1 trillion.');
    }
    if (!Number.isInteger(age) || !Number.isInteger(deathAge) ||
        age < 0 || deathAge > 120 || deathAge < age) {
      throw new Error('Enter whole ages from 0 to 120; expected age at death must be at least your current age.');
    }
    if (!Array.isArray(brackets) || brackets.length === 0 ||
        brackets.some((bracket, i) =>
          !Number.isFinite(bracket.threshold) || bracket.threshold < 0 ||
          !Number.isFinite(bracket.rate) || bracket.rate < 0 || bracket.rate > 100 ||
          (i === 0 && bracket.threshold !== 0) ||
          (i > 0 && (bracket.threshold <= brackets[i - 1].threshold ||
            bracket.rate < brackets[i - 1].rate)))) {
      throw new Error('Brackets must start at $0, have increasing thresholds, and have non-decreasing rates from 0% to 100%.');
    }
  }

  function distribute(amount, income, brackets) {
    return brackets.map((bracket, i) => {
      const upper = i + 1 < brackets.length ? brackets[i + 1].threshold : Infinity;
      const taxable = Math.max(0, Math.min(income + amount, upper) - Math.max(income, bracket.threshold));
      return { ...bracket, amount: taxable, tax: taxable * bracket.rate / 100 };
    });
  }

  function calculate(input) {
    validate(input);
    const years = input.deathAge - input.age + 1;
    const annualWithdrawal = input.savings / years;
    const annualDistribution = distribute(annualWithdrawal, input.income, input.brackets);
    const deathDistribution = distribute(input.savings, input.income, input.brackets);
    const annualTax = annualDistribution.reduce((sum, bracket) => sum + bracket.tax, 0);
    const deathTax = deathDistribution.reduce((sum, bracket) => sum + bracket.tax, 0);
    return {
      years, annualWithdrawal, annualDistribution, deathDistribution, annualTax,
      plannedTax: annualTax * years, deathTax,
      taxSaved: deathTax - annualTax * years
    };
  }

  return { calculate, distribute };
});
