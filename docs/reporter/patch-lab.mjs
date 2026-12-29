import { findPatch } from '../patch-search/review.mjs';

// All inputs and expected answers are fixed. Each exact source string
// maps to one known calculation. No part of a snippet runs as JavaScript.
const examples = [
  {
    id: 'room',
    task: 'Report space only when at least one seat is free.',
    inputs: 'Inputs are seats taken and total seats. A full room has no space.',
    source: 'function hasRoom(used, seats) {\n  return used <= seats;\n}',
    token: '<=',
    calculate: {
      '<=': (used, seats) => used <= seats,
      '<': (used, seats) => used < seats,
      '>': (used, seats) => used > seats,
      '>=': (used, seats) => used >= seats,
    },
    focused: [[[3, 3], false], [[2, 3], true]],
    regression: [[[0, 0], false], [[0, 2], true], [[9, 6], false]],
    independent: [[[11, 12], true], [[24, 24], false], [[1, 0], false]],
    lesson: 'Strictly less than handles the last free seat, a full room and an overbooking.',
  },
  {
    id: 'band',
    task: 'Round temperatures down to the nearest whole degree.',
    inputs: 'The input is a temperature in degrees Celsius. The result must never exceed it.',
    source: 'function band(temp) {\n  return Math.ceil(temp);\n}',
    token: 'ceil',
    calculate: { ceil: Math.ceil, floor: Math.floor, round: Math.round, trunc: Math.trunc },
    focused: [[[4.8], 4], [[2], 2]],
    regression: [[[0.7], 0], [[1.2], 1], [[0], 0]],
    independent: [[[-1.8], -2], [[-3.1], -4], [[-2], -2]],
    lesson: 'Only floor passes all eight tests. On a negative fraction, trunc moves toward zero. The five project tests had no negative temperatures.',
  },
  {
    id: 'fare',
    task: 'Charge the quoted fare or 15 credits, whichever is higher.',
    inputs: 'The input is a quoted fare in whole credits. Larger fares must stay unchanged.',
    source: 'function fare(quote) {\n  return Math.max(10, quote);\n}',
    token: 'max',
    calculate: { max: quote => Math.max(10, quote), min: quote => Math.min(10, quote) },
    focused: [[[12], 15], [[15], 15]],
    regression: [[[2], 15], [[14], 15], [[18], 18]],
    independent: [[[0], 15], [[10], 15], [[20], 20]],
    lesson: 'The minimum needs to change from 10 to 15. The search can replace max with min, but it leaves numeric constants alone.',
  },
];

function results(cases, calculate) {
  return cases.map(([args, expected]) => {
    const value = calculate(...args);
    return { args, expected, value, pass: value === expected };
  });
}

const passed = rows => rows.filter(row => row.pass).length;

async function search(example) {
  const { source, token, focused, regression, calculate } = example;
  const [left, right] = source.split(token);
  const copies = new Map(Object.entries(calculate).map(([name, fn]) => [left + name + right, { name, fn }]));
  const checked = new Map();
  const result = await findPatch({
    source, approved: true,
    check(text) {
      const copy = copies.get(text);
      if (!copy) throw Error('Unrecognized example');
      const suites = [focused, regression].map(cases => results(cases, copy.fn));
      const score = passed(suites.flat());
      checked.set(text, { ...copy, suites, score });
      return suites.map(rows => rows.map(row => row.pass));
    },
  });
  if (!['review', 'ambiguous', 'no match'].includes(result.reason)) throw Error('Incomplete search');
  const original = checked.get(source);
  checked.delete(source);
  return { example, original, left, right, result, copies: [...checked.values()] };
}

export async function mount(doc) {
  const get = id => doc.getElementById(id);
  const element = (tag, text, style) => {
    const el = doc.createElement(tag);
    el.textContent = text;
    if (style) el.className = style;
    return el;
  };
  const show = (id, value) => { get(id).textContent = value; };
  const labs = await Promise.all(examples.map(search));
  let active;
  let selected;

  function rows(id, title, before, after) {
    const label = element('th', title, 'group');
    label.colSpan = 4;
    label.scope = 'rowgroup';
    const header = doc.createElement('tr');
    header.append(label);
    const cell = ({ value, pass }) => {
      const td = element('td', (pass ? '✓ ' : '× ') + value, pass ? 'pass' : 'fail');
      td.setAttribute('aria-label', (pass ? 'Passed, ' : 'Failed, ') + value);
      return td;
    };
    const body = before.map((row, i) => {
      const tr = doc.createElement('tr');
      const input = element('th', row.args.join(', '));
      input.scope = 'row';
      tr.append(input, element('td', String(row.expected)), cell(row), cell(after[i]));
      return tr;
    });
    get(id).replaceChildren(header, ...body);
  }

  function verify() {
    const cases = active.example.independent;
    const after = results(cases, selected.fn);
    rows('independent', 'Independent tests', results(cases, active.original.fn), after);
    show('lesson', 'The selected copy passes ' + passed(after) + ' of 3 new tests. ' + active.example.lesson);
  }

  function inspect(copy) {
    selected = copy;
    const { original, copies, left, right } = active;
    for (const [i, button] of Array.from(get('edits').children).entries()) {
      button.setAttribute('aria-pressed', String(copies[i] === copy));
    }
    for (const [id, variant] of [['original', original], ['copy', copy]]) {
      get(id).replaceChildren(left, element('mark', variant.name), right);
      show(id + '-score', variant.score + ' / 5 passed');
    }
    show('change', 'Replacing ' + original.name + ' with ' + copy.name + ' passes ' + copy.score + ' of 5 project tests.');
    rows('focused', 'Focused tests', original.suites[0], copy.suites[0]);
    rows('regression', 'Regression tests', original.suites[1], copy.suites[1]);
    if (!get('verification').hidden) verify();
  }

  function toggle(expanded) {
    get('verification').hidden = !expanded;
    get('reveal').setAttribute('aria-expanded', String(expanded));
    show('reveal', expanded ? 'Hide independent tests' : 'Try 3 independent tests');
    if (expanded) verify();
  }

  function choose(lab) {
    active = lab;
    const { example, result, copies } = lab;
    for (const item of labs) get(item.example.id).setAttribute('aria-pressed', String(item === lab));
    show('problem', example.task);
    show('inputs', example.inputs);
    const matches = copies.filter(c => c.score === 5);
    show('decision', result.edit ? 'One edit for review' : 'No suggestion');
    show('reason', result.edit ? result.hint : matches.length ?
      matches.map(c => c.name).join(' and ') + ' both pass all five tests. The search stops at the second match.' :
      'No replacement passed all five tests. The original stays in place.');
    show('probes', result.probes + ' runs of 5 tests');
    get('edits').replaceChildren(...copies.map(copy => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.append(element('code', copy.name), element('span', copy.score + '/5'));
      const strip = element('span', '', 'strip');
      strip.setAttribute('aria-hidden', 'true');
      for (const test of copy.suites.flat()) strip.append(element('span', '', test.pass ? 'yes' : 'no'));
      button.append(strip);
      button.addEventListener('click', () => inspect(copy));
      return button;
    }));
    toggle(false);
    inspect(matches.at(-1) ?? copies[0]);
  }

  for (const lab of labs) get(lab.example.id).addEventListener('click', () => choose(lab));
  get('reveal').addEventListener('click', () => toggle(get('verification').hidden));
  choose(labs[0]);
  get('lab').hidden = false;
  get('fallback').hidden = true;
}

if (typeof document !== 'undefined') {
  mount(document).catch(() => {
    document.getElementById('fallback').textContent = 'The example checks could not run. No edit was suggested.';
  });
}
