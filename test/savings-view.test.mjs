import assert from 'node:assert/strict';
import test from 'node:test';
import view from '../docs/savings/app.js';
import { summarize } from '../savings/periods.mjs';

const quality = {
  tasks: 3, attempts: 4, first: 1, passed: 2, pending: 0,
  replays: 1, rejected: 1, unknown: 0, spend: 0.0024, costPerSuccess: 0.0012,
};
function snapshot(changes) {
  const data = structuredClone(view.example);
  for (const row of Object.values(data.periods)) delete row.quality;
  if (changes) data.periods.session.quality = { ...quality, ...changes };
  return data;
}

// Exercise the same render and refresh paths as the browser without a DOM dependency.
function page() {
  function element(tag) {
    return {
      tag, dataset: {}, children: [],
      setAttribute(key, value) { this[key] = value; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
    };
  }
  const nodes = new Map();
  function get(key) {
    if (!nodes.has(key)) nodes.set(key, element('div'));
    return nodes.get(key);
  }
  const doc = { createElement: element, getElementById: get, querySelector: get };
  const text = node => [node.textContent, ...node.children.map(text)].filter(Boolean).join(' ');
  return data => {
    assert.equal(view.valid(data), true);
    view.render(doc, data);
    const cards = get('cards').children.map(text);
    const turn = get('latest');
    return { cards, showHint: !get('no-ratings').hidden, latest: turn.hidden ? '' : text(turn) };
  };
}

test('the full input estimate appears only with a difference and a complete set of ratings', () => {
  const render = page();
  const data = snapshot({ fullInputSpend: 0.0032, fullInputPerSuccess: 0.0016 });
  assert.match(render(data).cards[0], /Est. cost per success \$0\.0012 At full input price \$0\.0016/);
  assert.doesNotMatch(render(snapshot()).cards[0], /At full input price/);
  const equal = snapshot({ fullInputSpend: 0.0024, fullInputPerSuccess: 0.0012 });
  assert.doesNotMatch(render(equal).cards[0], /At full input price/);
  for (const changes of [{ fullInputSpend: 1 }, { fullInputPerSuccess: 0 },
    { fullInputSpend: 0.01, fullInputPerSuccess: 0.001 }, { fullInputSpend: 0, fullInputPerSuccess: NaN },
    { fullInputSpend: 0, fullInputPerSuccess: 0, costPerSuccess: null, unknown: 1 }]) {
    assert.equal(view.valid(snapshot(changes)), false);
  }
});

test('latest turn changes between matched, paid and unpriced turns and clears with history', () => {
  const render = page();
  const records = [];
  const usage = { input: 75, output: 25, cacheRead: 0, cacheWrite: 0, extraCost: 0.5 };
  function add(kind) {
    records.push({ at: records.length, session: 'a', kind, usage });
    return render(summarize(records));
  }
  assert.equal(render(summarize([])).latest, '');
  assert.match(add('usage').latest, /100 tokens used · \$0\.500175 estimated spend/);
  const replay = add('reuse');
  assert.match(replay.latest, /Latest turn 100 tokens saved · \$0\.000175 estimated cost avoided/);
  assert.match(replay.cards[0], /50% of estimated tokens saved/);
  assert.match(add('usage').cards[0], /33\.3% of estimated tokens saved/);
  const unpriced = add('local');
  assert.match(unpriced.latest, /No matching call/);
  assert.doesNotMatch(unpriced.cards[0], /%/);
  assert.match(add('unknown').latest, /Missing usage/);
  assert.equal(render(summarize([])).latest, '');
  const old = snapshot();
  delete old.latest;
  assert.equal(render(old).latest, '');
});

test('latest turn must be a single compatible event, and incomplete data hides the saving rate', () => {
  for (const change of [{ events: 2 }, { calls: 1 }, { tokens: 51 }, { compared: 2 },
    { tokenSavings: 9999 }, { apeSavings: 1 }, { from: '2026-01-01' }]) {
    const data = snapshot();
    Object.assign(data.latest, change);
    assert.equal(view.valid(data), false);
  }
  const row = view.example.periods.session;
  assert.equal(view.shareSaved({ ...row, unknown: 1 }), null);
  assert.equal(view.shareSaved({ ...row, skipped: 2 }), null);
  assert.equal(view.shareSaved({ ...row, tokens: 0, tokenSavings: 0 }), null);
});

test('a live refresh adds ratings beside savings and removes stale values after clearing', () => {
  const render = page();
  const before = render(snapshot());
  assert.equal(before.showHint, true);
  assert.doesNotMatch(before.cards.join(' '), /Task outcomes/);
  const rated = snapshot({});
  rated.periods.week.quality = { ...quality, spend: 0, costPerSuccess: 0 };
  const { cards, showHint } = render(rated);
  assert.equal(showHint, false);
  assert.match(cards[0], /Task outcomes 4 attempts First-try passes 1 of 3 Eventual passes 2 of 3/);
  assert.match(cards[0], /Rejected replays 1 Est. cost per success \$0\.0012/);
  assert.match(cards[1], /Est. cost per success \$0\.00$/);
  assert.match(cards[2], /No tracked tasks/);
  assert.deepEqual(render(snapshot()), before);
});

test('pending tasks never count as failed ratings, missing charges and no passes leave cost blank', () => {
  const render = page();
  const pending = render(snapshot({ pending: 1, costPerSuccess: null })).cards[0];
  assert.match(pending, /First-try passes 1 of 2 Eventual passes 2 of 2/);
  assert.match(pending, /Est. cost per success — 1 task unrated/);
  const unrated = render(snapshot({ pending: 3, first: 0, passed: 0, costPerSuccess: null })).cards[0];
  assert.match(unrated, /First-try passes — Eventual passes —/);
  assert.doesNotMatch(unrated, /No passes/);
  const missing = render(snapshot({ unknown: 1, costPerSuccess: null })).cards[0];
  assert.match(missing, /Est. cost per success — 1 usage gap/);
  const failed = render(snapshot({ first: 0, passed: 0, costPerSuccess: null })).cards[0];
  assert.match(failed, /Est. cost per success — No passes/);
});

test('invalid outcome counts or an unsupported price cannot replace a good summary', () => {
  for (const changes of [
    { pending: 1 }, { unknown: 1 }, { tasks: 5 }, { passed: 4 }, { first: 3 },
    { attempts: -1 }, { replays: 0 }, { rejected: 0.1 }, { costPerSuccess: 0 },
    { costPerSuccess: null }, { spend: '0.0024' }, { costPerSuccess: Infinity },
    { unknown: 5, costPerSuccess: null },
  ]) assert.equal(view.valid(snapshot(changes)), false, JSON.stringify(changes));
});

test('the measured example shows an extra theoretical cost ceiling, separate from actual reuse', () => {
  const render = page();
  const data = structuredClone(view.example);
  const { cards } = render(data);
  assert.match(cards[0], /1,693 tokens saved/);
  assert.match(cards[0], /Theoretical cache ceiling \$0\.000761 · 89\.4%/);
  assert.match(cards[0], /per success if all 1,690 fresh tokens became cache reads/);
  for (const card of cards.slice(1)) {
    assert.match(card, /Theoretical cache ceiling \$0\.001608 · 89\.7%/);
    assert.match(card, /all 7,148 fresh tokens became cache reads/);
  }
  for (const row of Object.values(data.periods)) delete row.quality.freshInput;
  assert.doesNotMatch(render(data).cards.join(' '), /ceiling/);
  assert.deepEqual(render(view.example).cards, cards);
});

test('the ceiling uses the unrounded budget check and never appears for unfinished or unpriced results', () => {
  const render = page();
  const usage = { input: 100, output: 20, cacheRead: 100, cacheWrite: 40, extraCost: 0.00006001 };
  const event = { session: 'a', at: 10, task: 1, attempt: 1 };
  const paid = { ...event, kind: 'usage', usage };
  const pass = { ...event, kind: 'pass' };
  const card = (events, rates) => render(summarize(events, { now: 10, rates })).cards[0];
  assert.match(card([paid, pass]), /Theoretical cache ceiling \$0\.00009 · <30% .*falls short of 30%/);
  assert.match(card([paid, pass], { ...view.example.rates, cacheRead: 1.5 }), /\$0\.00 · 0% .*no price advantage/);
  assert.match(card([{ ...paid, usage: { ...usage, input: 0 } }, pass]), /No fresh input left to cache/);
  for (const events of [[paid], [paid, { ...pass, kind: 'fail' }], [{ ...paid, kind: 'reuse' }, pass],
    [{ ...paid, kind: 'unknown' }, pass], [paid, pass, { ...paid, task: 2 }],
    [paid, pass, { ...paid, task: 2, kind: 'unknown' }, { ...pass, task: 2 }]]) {
    assert.doesNotMatch(card(events), /ceiling|within this|falls short/);
  }
});
