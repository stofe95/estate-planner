(function (root, factory) {
  const planner = factory();
  if (typeof module === 'object' && module.exports) module.exports = planner;
  else root.RRSPPlanner = planner;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function validate({ savings, age, deathAge, income, brackets, annualReturn = 0 }) {
    if (!Number.isFinite(savings) || savings < 0 || savings > 1e12 ||
        !Number.isFinite(income) || income < 0 || income > 1e12) {
      throw new Error('Enter savings and other income between $0 and $1 trillion.');
    }
    if (!Number.isInteger(age) || !Number.isInteger(deathAge) ||
        age < 0 || deathAge > 120 || deathAge < age) {
      throw new Error('Enter whole ages from 0 to 120; expected age at death must be at least your current age.');
    }
    if (!Number.isFinite(annualReturn) || annualReturn < -100 || annualReturn > 100) {
      throw new Error('Enter an annual return between -100% and 100%.');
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
    const growth = 1 + (input.annualReturn ?? 0) / 100;
    let withdrawalFactor = growth;
    for (let year = 1; year < years && withdrawalFactor > 0; year++) {
      withdrawalFactor = growth * withdrawalFactor / (1 + withdrawalFactor);
    }
    const annualWithdrawal = input.savings * withdrawalFactor;
    const plannedWithdrawals = annualWithdrawal * years;
    const deathWithdrawal = input.savings * Math.pow(growth, years);
    const balances = [{ age: input.age, initial: true, planned: input.savings, death: input.savings }];
    const logGrowth = Math.log(growth);
    for (let elapsed = 1; elapsed <= years; elapsed++) {
      let planned = 0;
      // Avoid subtracting nearly equal compounded values, especially for long, high-return projections.
      if (elapsed < years && growth === 1) {
        planned = input.savings * (years - elapsed) / years;
      } else if (elapsed < years && growth > 1) {
        planned = input.savings * Math.expm1(-(years - elapsed) * logGrowth) /
          Math.expm1(-years * logGrowth);
      } else if (elapsed < years && growth > 0) {
        planned = input.savings * Math.exp(elapsed * logGrowth) *
          Math.expm1((years - elapsed) * logGrowth) / Math.expm1(years * logGrowth);
      }
      balances.push({
        age: input.age + elapsed - 1, initial: false, planned,
        death: elapsed === years ? 0 : input.savings * Math.pow(growth, elapsed)
      });
    }
    const annualDistribution = distribute(annualWithdrawal, input.income, input.brackets);
    const plannedDistribution = annualDistribution.map(bracket => ({
      ...bracket, amount: bracket.amount * years, tax: bracket.tax * years
    }));
    const deathDistribution = distribute(deathWithdrawal, input.income, input.brackets);
    const annualTax = annualDistribution.reduce((sum, bracket) => sum + bracket.tax, 0);
    const plannedTax = plannedDistribution.reduce((sum, bracket) => sum + bracket.tax, 0);
    const deathTax = deathDistribution.reduce((sum, bracket) => sum + bracket.tax, 0);
    return {
      years, annualWithdrawal, annualDistribution, plannedDistribution, deathDistribution, annualTax,
      plannedWithdrawals, deathWithdrawal, plannedTax, deathTax, balances,
      plannedProceeds: plannedWithdrawals - plannedTax,
      deathProceeds: deathWithdrawal - deathTax,
      taxSaved: deathTax - plannedTax
    };
  }

  return { calculate, distribute };
});
