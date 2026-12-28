(function () {
  'use strict';

  const defaults = {
    savings: 500000, age: 60, deathAge: 85, income: 30000,
    brackets: [
      { threshold: 0, rate: 15 }, { threshold: 55867, rate: 20.5 },
      { threshold: 111733, rate: 26 }, { threshold: 173205, rate: 29 },
      { threshold: 246752, rate: 33 }
    ]
  };
  const storageKey = 'rrsp-planner-v1';
  const form = document.getElementById('planner-form');
  const bracketsElement = document.getElementById('brackets');
  const error = document.getElementById('error');
  const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
  const number = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 });
  const colors = ['#226b68', '#419b85', '#8abb8b', '#e7b658', '#d97b55', '#986c9c', '#5676a5'];

  function labelBracketRows() {
    Array.from(bracketsElement.children).forEach((row, index) => {
      row.querySelector('[data-field="threshold"]').setAttribute('aria-label', `Bracket ${index + 1} income from`);
      row.querySelector('[data-field="rate"]').setAttribute('aria-label', `Bracket ${index + 1} rate percent`);
      row.querySelector('button').setAttribute('aria-label', `Remove bracket ${index + 1}`);
    });
  }

  function addBracket(bracket = { threshold: '', rate: '' }) {
    const row = document.createElement('div');
    row.className = 'bracket-row';
    for (const [name, value] of [['threshold', bracket.threshold], ['rate', bracket.rate]]) {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = 'any';
      input.value = value;
      input.dataset.field = name;
      row.append(input);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '×';
    remove.addEventListener('click', () => { row.remove(); labelBracketRows(); });
    row.append(remove);
    bracketsElement.append(row);
    labelBracketRows();
  }

  function populate(data) {
    document.getElementById('savings').value = data.savings;
    document.getElementById('age').value = data.age;
    document.getElementById('death-age').value = data.deathAge;
    document.getElementById('income').value = data.income;
    bracketsElement.replaceChildren();
    data.brackets.forEach(addBracket);
  }

  function readNumber(input) {
    return input.value.trim() === '' ? NaN : Number(input.value);
  }

  function readInputs() {
    return {
      savings: readNumber(document.getElementById('savings')),
      age: readNumber(document.getElementById('age')),
      deathAge: readNumber(document.getElementById('death-age')),
      income: readNumber(document.getElementById('income')),
      brackets: Array.from(bracketsElement.children, row => ({
        threshold: readNumber(row.querySelector('[data-field="threshold"]')),
        rate: readNumber(row.querySelector('[data-field="rate"]'))
      }))
    };
  }

  function label(bracket, next) {
    return next ? `${money.format(bracket.threshold)}–${money.format(next.threshold)}` : `${money.format(bracket.threshold)}+`;
  }

  function renderRates(brackets) {
    const chart = document.getElementById('rates-chart');
    chart.replaceChildren();
    brackets.forEach((bracket, index) => {
      const row = document.createElement('div');
      row.className = 'rate-row';
      const range = document.createElement('span');
      range.textContent = label(bracket, brackets[index + 1]);
      const track = document.createElement('div');
      track.className = 'rate-track';
      const bar = document.createElement('div');
      bar.className = 'rate-bar';
      bar.style.width = `${bracket.rate}%`;
      bar.style.backgroundColor = colors[index % colors.length];
      track.append(bar);
      const rate = document.createElement('strong');
      rate.textContent = `${number.format(bracket.rate)}%`;
      row.append(range, track, rate);
      chart.append(row);
    });
  }

  function renderDistribution(input, result) {
    const chart = document.getElementById('distribution-chart');
    chart.replaceChildren();
    for (const [title, distribution, multiplier] of [
      ['Spread over time', result.annualDistribution, result.years],
      ['All at death', result.deathDistribution, 1]
    ]) {
      const heading = document.createElement('h3');
      heading.textContent = title;
      const bar = document.createElement('div');
      bar.className = 'stacked-bar';
      bar.setAttribute('aria-hidden', 'true');
      const list = document.createElement('ul');
      list.className = 'legend';
      distribution.forEach((bracket, index) => {
        const amount = bracket.amount * multiplier;
        const segment = document.createElement('div');
        segment.style.width = `${input.savings ? amount / input.savings * 100 : 0}%`;
        segment.style.backgroundColor = colors[index % colors.length];
        bar.append(segment);
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'swatch';
        swatch.style.backgroundColor = colors[index % colors.length];
        item.append(swatch, document.createTextNode(`${number.format(bracket.rate)}% (${label(bracket, input.brackets[index + 1])}): ${money.format(amount)}`));
        list.append(item);
      });
      chart.append(heading, bar, list);
    }
  }

  function calculate(save = true) {
    try {
      const input = readInputs();
      const result = RRSPPlanner.calculate(input);
      document.getElementById('annual-withdrawal').textContent = money.format(result.annualWithdrawal);
      document.getElementById('years').textContent = `per year for ${result.years} ${result.years === 1 ? 'year' : 'years'}`;
      document.getElementById('tax-saved').textContent = money.format(Math.max(0, result.taxSaved));
      document.getElementById('planned-tax').textContent = money.format(result.plannedTax);
      document.getElementById('death-tax').textContent = money.format(result.deathTax);
      renderRates(input.brackets);
      renderDistribution(input, result);
      document.getElementById('results').hidden = false;
      error.textContent = '';
      if (save) {
        try { localStorage.setItem(storageKey, JSON.stringify(input)); } catch (_) { /* Storage may be unavailable. */ }
      }
    } catch (e) {
      error.textContent = e.message;
      document.getElementById('results').hidden = true;
    }
  }

  document.getElementById('add-bracket').addEventListener('click', () => addBracket());
  document.getElementById('reset').addEventListener('click', () => {
    try { localStorage.removeItem(storageKey); } catch (_) { /* Storage may be unavailable. */ }
    populate(defaults);
    calculate(false);
  });
  form.addEventListener('submit', event => { event.preventDefault(); calculate(); });

  let initial = defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) {
      RRSPPlanner.calculate(saved);
      initial = saved;
    }
  } catch (_) { /* Ignore unavailable or invalid saved data. */ }
  populate(initial);
  calculate(false);
})();
