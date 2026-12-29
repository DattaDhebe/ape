import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import view from '../docs/savings/app.js';

function dashboard() {
  function element(tag) {
    return {
      tag, children: [], dataset: {}, style: { setProperty(name, value) { this[name] = value; } },
      setAttribute(name, value) { this[name] = value; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener() {},
    };
  }
  const nodes = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, element('div'));
    return nodes.get(id);
  };
  const doc = { body: element('body'), createElement: element, getElementById: get,
    querySelector: get, querySelectorAll: () => [] };
  const cards = () => get('cards').children.map(card => {
    const pick = name => card.children.find(child => child.className === name);
    const total = pick('estimate').children[0];
    const track = pick('share')?.children[0];
    return { card, total, track, progress: track?.children[0] };
  });
  const render = data => {
    assert.ok(view.valid(data));
    view.render(doc, data);
    return cards();
  };
  return { doc, render, cards };
}

test('the recorded savings enter once and only a changed period or metric moves again', () => {
  const { render } = dashboard();
  const data = structuredClone(view.example);
  for (const { card, total, track, progress } of render(data)) {
    assert.equal(total.dataset.changed, 'yes');
    assert.equal(total.textContent, view.dollars(data.periods[card.dataset.period].apeSavings));
    assert.equal(track.style['--from-share'], '0%');
    assert.equal(track.style['--to-share'], '50%');
    assert.equal(progress.value, 0.5);
    assert.equal(progress['aria-hidden'], 'true');
  }
  // A rating changes the breakdown but neither animated value.
  data.periods.session.quality.first = 1;
  for (const { total, track } of render(data)) {
    assert.equal(total.dataset.changed, undefined);
    assert.equal(track.dataset.changed, undefined);
  }
  data.periods.session.tokens *= 3;
  data.periods.week.apeSavings += 0.01;
  const [session, week, month] = render(data);
  assert.equal(session.track.dataset.changed, 'yes');
  assert.equal(session.track.style['--from-share'], '50%');
  assert.equal(session.track.style['--to-share'], '25%');
  assert.equal(session.progress.value, 0.25);
  assert.equal(session.total.dataset.changed, undefined);
  assert.equal(week.total.dataset.changed, 'yes');
  assert.equal(week.total.textContent, '$0.017172');
  assert.equal(week.track.dataset.changed, undefined);
  assert.equal(month.total.dataset.changed, undefined);
  assert.equal(month.track.dataset.changed, undefined);
  // No stale bar or animated dollar placeholder when the period clears.
  delete data.latest;
  const row = data.periods.session;
  Object.assign(row, { events: 1, skipped: 0, compared: 0, tokenSavings: null, apeSavings: null });
  const [empty] = render(data);
  assert.equal(empty.track, undefined);
  assert.equal(empty.total.textContent, '—');
  assert.equal(empty.total.dataset.changed, undefined);
  assert.equal(render(view.example)[0].track.style['--from-share'], '0%');
});

test('a live poll changing only the timestamp leaves the existing animation nodes in place', async () => {
  const { doc, cards } = dashboard();
  let poll;
  const data = structuredClone(view.example);
  const win = {
    location: new URL('http://127.0.0.1:54321/' + 'a'.repeat(48) + '/'),
    setTimeout(fn, ms) { if (ms === 3000) poll = fn; },
    clearTimeout() {},
    async fetch() { return { ok: true, json: () => structuredClone(data) }; },
  };
  view.mount(doc, win);
  await new Promise(resolve => setImmediate(resolve));
  const [first] = cards();
  data.updated = '2026-12-27T14:17:45.941Z';
  await poll();
  assert.equal(cards()[0].track, first.track);
  assert.equal(cards()[0].total, first.total);
});

test('motion is opt-in by system preference with no continuous animations', async () => {
  const css = await readFile(new URL('../docs/savings/style.css', import.meta.url), 'utf8');
  const [base, motion] = css.split('@media(prefers-reduced-motion:no-preference)');
  assert.doesNotMatch(base, /animation:|@keyframes/);
  assert.match(motion, /\.ape-savings\[data-changed\].*animation:amount-arrive/);
  assert.match(motion, /@media\(forced-colors:none\)[\s\S]*animation:share-fill/);
  assert.doesNotMatch(motion, /infinite/);
});
