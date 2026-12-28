(function () {
  'use strict';

  const defaults = {
    savings: 500000, age: 60, deathAge: 85, income: 30000, annualReturn: 0,
    brackets: RRSPPlanner.ontario2026CombinedBrackets()
  };
  const storageKey = 'rrsp-planner-v2';
  const legacyStorageKey = 'rrsp-planner-v1';
  const form = document.getElementById('planner-form');
  const bracketsElement = document.getElementById('brackets');
  const error = document.getElementById('error');
  const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
  const compactMoney = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', notation: 'compact', maximumFractionDigits: 1 });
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
    document.getElementById('annual-return').value = data.annualReturn;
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
      annualReturn: readNumber(document.getElementById('annual-return')),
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
    for (const [title, distribution, total] of [
      ['Spread over time', result.plannedDistribution, result.plannedWithdrawals],
      ['All at death', result.deathDistribution, result.deathWithdrawal]
    ]) {
      const heading = document.createElement('h3');
      heading.textContent = title;
      const bar = document.createElement('div');
      bar.className = 'stacked-bar';
      bar.setAttribute('aria-hidden', 'true');
      const list = document.createElement('ul');
      list.className = 'legend';
      distribution.forEach((bracket, index) => {
        const amount = bracket.amount;
        const segment = document.createElement('div');
        segment.style.width = `${total ? amount / total * 100 : 0}%`;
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

  function renderBalances(input, result) {
    const chart = document.getElementById('balance-chart');
    chart.replaceChildren();
    const legend = document.createElement('p');
    legend.className = 'balance-legend';
    for (const [label, className] of [['Spread over time', 'planned'], ['All at death', 'death']]) {
      const item = document.createElement('span');
      const swatch = document.createElement('span');
      swatch.className = `line-swatch ${className}`;
      item.append(swatch, document.createTextNode(label));
      legend.append(item);
    }

    const svgNS = 'http://www.w3.org/2000/svg';
    function svgElement(name, attributes, text) {
      const element = document.createElementNS(svgNS, name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      if (text !== undefined) element.textContent = text;
      return element;
    }
    const svg = svgElement('svg', { viewBox: '0 0 640 260', class: 'balance-plot', 'aria-hidden': 'true' });
    const maximum = Math.max(...result.balances.flatMap(point => [point.planned, point.death]));
    const scale = maximum || 1;
    const x = index => 90 + index / result.years * 530;
    const y = value => 220 - value / scale * 205;
    for (const fraction of [0, 0.5, 1]) {
      const height = y(scale * fraction);
      svg.append(svgElement('line', { x1: 90, x2: 620, y1: height, y2: height, class: 'grid-line' }));
      const value = maximum * fraction;
      const label = value >= 1e15 ? `$${value.toExponential(1)}` : compactMoney.format(value);
      svg.append(svgElement('text', { x: 82, y: height + 4, 'text-anchor': 'end' }, label));
    }
    svg.append(svgElement('text', { x: 90, y: 246, 'text-anchor': 'start' }, `Start (age ${input.age})`));
    svg.append(svgElement('text', { x: 620, y: 246, 'text-anchor': 'end' }, `Age ${input.deathAge}`));
    for (const key of ['planned', 'death']) {
      const points = result.balances.map((point, index) => `${x(index)},${y(point[key])}`).join(' ');
      svg.append(svgElement('polyline', { points, class: `balance-line ${key}` }));
    }

    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'View yearly balances as a table';
    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrap';
    const table = document.createElement('table');
    const caption = document.createElement('caption');
    caption.textContent = 'RRSP balances before withdrawals begin and after each year-end withdrawal';
    const head = document.createElement('thead');
    const header = document.createElement('tr');
    for (const text of ['Year', 'Spread over time', 'All at death']) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = text;
      header.append(cell);
    }
    head.append(header);
    const body = document.createElement('tbody');
    result.balances.forEach(point => {
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = point.initial ? `Start (age ${point.age})` : `Age ${point.age}`;
      row.append(label);
      for (const value of [point.planned, point.death]) {
        const cell = document.createElement('td');
        cell.textContent = money.format(value);
        row.append(cell);
      }
      body.append(row);
    });
    table.append(caption, head, body);
    wrapper.append(table);
    details.append(summary, wrapper);
    chart.append(legend, svg, details);
  }

  function calculate(save = true) {
    try {
      const input = readInputs();
      const result = RRSPPlanner.calculate(input);
      document.getElementById('annual-withdrawal').textContent = money.format(result.annualWithdrawal);
      document.getElementById('years').textContent = `per year for ${result.years} ${result.years === 1 ? 'year' : 'years'}`;
      document.getElementById('planned-withdrawals').textContent = money.format(result.plannedWithdrawals);
      document.getElementById('planned-tax').textContent = money.format(result.plannedTax);
      document.getElementById('planned-proceeds').textContent = money.format(result.plannedProceeds);
      document.getElementById('death-withdrawal').textContent = money.format(result.deathWithdrawal);
      document.getElementById('death-tax').textContent = money.format(result.deathTax);
      document.getElementById('death-proceeds').textContent = money.format(result.deathProceeds);
      renderRates(input.brackets);
      renderDistribution(input, result);
      renderBalances(input, result);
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
    const savedJson = localStorage.getItem(storageKey) || localStorage.getItem(legacyStorageKey);
    const saved = JSON.parse(savedJson);
    if (saved) {
      RRSPPlanner.calculate(saved);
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
      initial = {
        ...defaults,
        ...saved,
        brackets: isLegacyPreset ? defaults.brackets : saved.brackets
      };
    }
  } catch (_) { /* Ignore unavailable or invalid saved data. */ }
  populate(initial);
  calculate(false);
})();
