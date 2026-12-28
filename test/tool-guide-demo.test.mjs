import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { comparison } from '../eval/agent/tool-guide/summary.mjs';

const read = name => readFileSync(new URL('../docs/reporter/tool-guide.' + name, import.meta.url), 'utf8');
const html = read('html');
const script = read('js');
const contents = el => [el.textContent, ...el.children.map(contents)].filter(Boolean).join(' ');

// Synthetic rows exercise display behavior independently of published grades.
function sample() {
  const pairs = [];
  for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) {
    for (const language of ['en', 'es', 'fr']) for (const workload of ['code', 'extraction', 'classification', 'writing']) {
      const code = workload === 'code';
      const needsSource = !code && language !== 'en';
      const baseline = {
        pass: true, executable: code, saved: code, visible: code, verified: code, calls: 2, input: 100,
        cacheRead: 1000, cacheWrite: 0, output: 100, extraCost: 0, unknown: false, modelReads: 1,
        readFirst: false, needsSource, sourceReceived: needsSource, limit: false, exit: false,
        checks: Number(code), extraSuites: Number(code), receivedChecks: Number(code), reportBytes: 0,
      };
      const counts = { ...baseline, readFirst: needsSource, output: 25 };
      const optimized = { ...counts, pass: !code, executable: false };
      if (agent === 'claude' && repeat === 1 && workload === 'writing' && language === 'es') {
        Object.assign(optimized, { unknown: true, pass: false, sourceReceived: false });
      }
      pairs.push({ agent, repeat, language, workload, baseline, counts, optimized });
    }
  }
  return { pairs, rates: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 },
    guide: true, release: false, inconclusive: [] };
}

function page(hash = '', data = sample(), study = 'tool-guide') {
  const role = study === 'workbench-role';
  const file = ext => readFileSync(new URL('../docs/reporter/' + study + ext, import.meta.url), 'utf8');
  const template = role ? file('.html') : html;
  function element(tag) {
    return {
      tag, children: [], dataset: {},
      setAttribute(key, value) { this[key] = value; },
      toggleAttribute(key, value) { this[key] = value; },
      addEventListener(type, fn) { this[type] = fn; },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      insertRow() { const row = element('tr'); this.append(row); return row; },
      insertCell() { const cell = element('td'); this.append(cell); return cell; },
    };
  }
  const ui = {};
  for (const [tag, id] of template.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    assert.ok(!Object.hasOwn(ui, id), 'Duplicate ID ' + id);
    ui[id] = { ...element(tag), hidden: tag.includes(' hidden') };
  }
  const selects = [];
  for (const [, id, choices] of template.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)) {
    const el = ui[id];
    el.options = [...choices.matchAll(/<option value="([^"]*)">([^<]+)<\/option>/g)]
      .map(([, value, textContent]) => ({ value, textContent }));
    el.value = el.options[0].value;
    Object.defineProperty(el, 'selectedIndex', { set(i) { this.value = this.options[i].value; } });
    Object.defineProperty(el, 'selectedOptions', { get() { return this.options.filter(o => o.value === this.value); } });
    selects.push(el);
  }
  const buttons = [...template.matchAll(/data-agent="([^"]+)"/g)].map(([, agent]) => {
    const button = element('button');
    button.dataset.agent = agent;
    ui[agent] = button;
    return button;
  });
  ui.filters.querySelectorAll = () => selects;
  const document = { getElementById: id => ui[id], createElement: element, querySelectorAll: () => buttons };
  const context = { document, location: { hash }, comparison };
  if (role) {
    context.workbenchStudy = data;
    runInNewContext(file('.js'), context);
  } else context.toolGuideStudy = data;
  runInNewContext(script, context);
  return ui;
}

test('tool guide charts show matched first passes, estimates, source receipts and round variation', () => {
  const ui = page();
  assert.equal(ui.missing.hidden, true);
  assert.equal(ui.codex['aria-pressed'], 'true');
  assert.match(ui.headline.textContent, /50\.0% lower/);
  assert.match(contents(ui.metrics), /24\/24 · 100\.0%/);
  assert.match(contents(ui.metrics), /\$0\.000600.*\$0\.000300/);
  assert.match(contents(ui.metrics), /28,800.*27,000/);
  assert.match(contents(ui.metrics), /\$0\.014400.*\$0\.007200/);
  assert.match(contents(ui.stages), /first action Original 0\/12 Tool guide 12\/12/);
  assert.match(contents(ui.stages), /final save Original 6\/6 Tool guide 6\/6/);
  assert.equal(ui.breakdown.children.length, 3);
  assert.match(contents(ui.breakdown), /Round 1.*Round 2.*Code repair.*Classification.*Spanish.*French/);
  assert.match(contents(ui.ledger), /Eventual passes 24 24/);
  ui.price.value = 'full';
  ui.filters.change();
  assert.match(ui.headline.textContent, /20\.0% lower/);
  assert.match(ui.rates.textContent, /fresh input rate/);
});

test('the selected setup and workload reveal missing costs and lost repairs without claiming a saving', () => {
  const ui = page('#claude-combined');
  assert.equal(ui.claude['aria-pressed'], 'true');
  assert.equal(ui.versus.value, 'baseline-optimized');
  assert.match(ui.headline.textContent, /Inconclusive/);
  assert.match(ui.caution.textContent, /usage is missing/);
  assert.match(contents(ui.stages), /Answered correctly with the required source Original 12\/12 Guide \+ reporter 11\/12/);
  assert.match(contents(ui.metrics), /≥/);
  ui.codex.click();
  ui.workload.value = 'code';
  ui.language.value = 'fr';
  ui.round.value = '2';
  ui.filters.change();
  assert.match(ui.matched.textContent, /1 matched pair · 0 gained · 1 lost/);
  assert.match(ui.caution.textContent, /Zero correct deliveries.*working repair was lost/);
  assert.match(contents(ui.metrics), /Undefined/);
  assert.equal(ui['source-note'].hidden, true);
  assert.equal(ui['repair-note'].hidden, false);
  ui.versus.value = 'counts-optimized';
  ui.workload.value = 'classification';
  ui.language.value = 'en';
  ui.filters.change();
  assert.equal(ui.stages.children.length, 0);
  assert.match(ui.scope.textContent, /self-contained/);
  ui.reset.click();
  assert.equal(ui.versus.value, 'baseline-counts');
  assert.equal(ui.stages.children.length, 2);
  assert.equal(ui.caution.hidden, true);
  assert.match(ui.verdict.textContent, /guide alone met.*reporter did not meet/);
});

test('a missing repair grade fails delivery without implying the code failed tests', () => {
  const data = sample();
  const pair = data.pairs.find(p => p.agent === 'codex' && p.workload === 'code');
  Object.assign(pair.counts, { pass: false, executable: false, verified: false, saved: false, unknown: true });
  const ui = page('', data);
  assert.match(ui.caution.textContent, /usage is missing/);
  assert.doesNotMatch(ui.caution.textContent, /working repair/);
  assert.match(contents(ui.stages), /required source Original 12\/12 Tool guide 12\/12/);
  assert.match(contents(ui.stages), /executable cases Original 6\/6 Tool guide ≥5\/6/);
  assert.match(contents(ui.stages), /test evidence Original 6\/6 Tool guide 5\/6/);
  assert.match(ui.matched.textContent, /0 gained · 1 lost/);
});

test('the study falls back to the public CSV without sending any data', () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /href="tool-guide\.csv" download/);
  assert.match(html, /src="tool-guide-data\.js" defer>[\s\S]*src="tool-guide\.js" defer>/);
  assert.doesNotMatch(script, /innerHTML|fetch\(|localStorage|sessionStorage|sendBeacon/);
  assert.equal(page('', null).missing.hidden, false);
  assert.equal(page('', { pairs: [] }).filters.hidden, true);
});

test('the short role page reuses the charts and distinguishes the two Claude comparisons', () => {
  const markup = readFileSync(new URL('../docs/reporter/workbench-role.html', import.meta.url), 'utf8');
  assert.match(markup, /connect-src 'none'/);
  assert.match(markup, /href="workbench-role\.csv" download/);
  assert.deepEqual([...markup.matchAll(/<script src="([^"]+)" defer>/g)].map(m => m[1]),
    ['workbench-role-data.js', 'workbench-role.js', 'tool-guide.js']);
  const ui = page('#claude-reporter', sample(), 'workbench-role');
  assert.equal(ui.claude['aria-pressed'], 'true');
  assert.equal(ui.versus.value, 'counts-optimized');
  assert.doesNotMatch(ui['setup-note'].textContent, /Git status/);
  assert.match(ui.headline.textContent, /Inconclusive/);
  assert.match(contents(ui.stages), /Short role 12\/12 Role \+ reporter 11\/12/);
  ui.versus.value = 'baseline-counts';
  ui.filters.change();
  assert.match(ui['setup-note'].textContent, /Git status/);
  assert.match(contents(ui.metrics), /Stock.*Short role/);
  assert.match(ui.verdict.textContent, /short role alone met.*reporter did not meet/);
  ui.codex.click();
  assert.doesNotMatch(ui['setup-note'].textContent, /Git status/);
  assert.equal(page('', null, 'workbench-role').missing.hidden, false);
});
