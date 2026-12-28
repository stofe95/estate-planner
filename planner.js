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

  function ontario2026CombinedBrackets() {
    const federal = [
      { threshold: 0, rate: 14 },
      { threshold: 58523, rate: 20.5 },
      { threshold: 117045, rate: 26 },
      { threshold: 181440, rate: 29 },
      { threshold: 258482, rate: 33 }
    ];
    const ontario = [
      { threshold: 0, rate: 5.05 },
      { threshold: 54969, rate: 9.15 },
      { threshold: 109941, rate: 11.16 },
      { threshold: 150000, rate: 12.16 },
      { threshold: 220000, rate: 13.16 }
    ];
    const thresholds = new Set([
      ...federal.map(bracket => bracket.threshold),
      ...ontario.map(bracket => bracket.threshold)
    ]);

    const surtaxThresholdIncomes = [];
    for (const basicTaxThreshold of [5315, 6802]) {
      let low = 0;
      let high = 220000;
      while (high - low > 0.01) {
        const midpoint = (low + high) / 2;
        let tax = 0;
        let previous = 0;
        ontario.forEach((bracket, i) => {
          const upper = i + 1 < ontario.length ? ontario[i + 1].threshold : Infinity;
          tax += Math.max(0, Math.min(midpoint, upper) - Math.max(previous, bracket.threshold)) *
            bracket.rate / 100;
          previous = bracket.threshold;
        });
        if (tax < basicTaxThreshold) low = midpoint;
        else high = midpoint;
      }
      const threshold = (low + high) / 2;
      thresholds.add(threshold);
      surtaxThresholdIncomes.push(threshold);
    }

    return Array.from(thresholds).sort((a, b) => a - b).map(threshold => {
      function marginalRate(table) {
        for (let i = table.length - 1; i >= 0; i--) {
          if (threshold >= table[i].threshold) return table[i].rate;
        }
        return 0;
      }
      const ontarioSurtax = threshold >= surtaxThresholdIncomes[1] ? 0.56 :
        threshold >= surtaxThresholdIncomes[0] ? 0.20 : 0;
      const ontarioRate = marginalRate(ontario) * (1 + ontarioSurtax);
      return {
        threshold,
        rate: Number((marginalRate(federal) + ontarioRate).toFixed(4))
      };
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

  function migrateSavedInputs(saved, defaults) {
    if (!saved) return defaults;
    const legacyFederalBrackets = [
      { threshold: 0, rate: 15 },
      { threshold: 55867, rate: 20.5 },
      { threshold: 111733, rate: 26 },
      { threshold: 173205, rate: 29 },
      { threshold: 246752, rate: 33 }
    ];
    const isLegacyPreset = Array.isArray(saved.brackets) &&
      saved.brackets.length === legacyFederalBrackets.length &&
      saved.brackets.every((bracket, i) =>
        bracket.threshold === legacyFederalBrackets[i].threshold &&
        bracket.rate === legacyFederalBrackets[i].rate);
    return {
      ...defaults,
      ...saved,
      brackets: isLegacyPreset ? defaults.brackets : saved.brackets
    };
  }

  return { calculate, distribute, ontario2026CombinedBrackets, migrateSavedInputs };
});
