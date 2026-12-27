import assert from 'node:assert/strict';
import test from 'node:test';
import view from '../docs/savings/app.js';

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
    return { cards, showHint: !get('no-ratings').hidden };
  };
}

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
