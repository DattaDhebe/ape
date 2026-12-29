import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { summarize } from '../eval/global/report.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('docs/languages/models.html');
const script = read('docs/languages/models.js');
const css = read('docs/languages/models.css');
const languages = ['en','es','hi','ja'].map(id => ({ id, name:id }));
const tasks = ['classification','extraction'].map(id => ({ id, name:id }));
const rates = { input:1, output:4 };
const models = ['coder','qwen3'].map(name => {
  const { model, rounds } = JSON.parse(read('eval/global/' + name + '.json'));
  const rows = [];
  for (const round of [0,1,2]) for (const language of ['all', ...languages.map(t => t.id)]) {
    for (const task of ['all', ...tasks.map(t => t.id)]) {
      const records = (round ? rounds[round - 1] : rounds.flat()).filter(r =>
        (language === 'all' || r.language === language) && (task === 'all' || r.task === task));
      rows.push({ round, task, language, ...summarize(records,rates) });
    }
  }
  return { name, model, rows };
});
const data = { models, languages, tasks };
const content = el => [el.textContent,...el.children.map(content)].filter(t => t !== undefined && t !== '').join(' ');
const descendants = (el,tag) => [el,...el.children.flatMap(c => descendants(c,tag))].filter(c => c.tag === tag);

function page(modelStudy = data) {
  const element = tag => ({
    tag, children:[], attributes:{}, hidden:false,
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(key, fn) { this[key] = fn; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
  });
  const controls = {};
  for (const [text, name, id] of html.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)) {
    assert.ok(!Object.hasOwn(controls,id), id);
    controls[id] = element(name);
    controls[id].hidden = text.includes(' hidden');
  }
  for (const [,id,options] of html.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)) {
    const select = controls[id];
    for (const [,value] of options.matchAll(/<option value="([^"]+)">/g)) select.append({ value });
    Object.defineProperty(select, 'selectedIndex', { set(i) { this.value = this.children[i].value; } });
    select.selectedIndex = 0;
  }
  const document = {
    createElement:element,
    getElementById:id => controls[id],
    createElementNS(ns,tag) {
      assert.equal(ns,'http://www.w3.org/2000/svg');
      return element(tag);
    },
  };
  runInNewContext(script,{ document,modelStudy });
  return controls;
}

test('language, task and round filters update all model charts and ledgers on a shared scale', () => {
  const ui = page();
  assert.ok(ui.missing.hidden && !ui.viewer.hidden);
  assert.equal(ui.language.children.length, 5);
  assert.equal(ui.task.children.length, 3);
  assert.equal(ui.round.children.length, 3);
  assert.equal(ui.models.children.length, 2);
  const bars = descendants(ui.models,'rect');
  assert.equal(bars.length, 12);
  assert.equal(models[0].rows.length, 45);
  const dollar = x => x === null ? '—' : '$' + x.toFixed(7);
  for (const [i,choice] of models[0].rows.entries()) {
    const keys = ['round','task','language'];
    for (const key of keys) ui[key].value = String(choice[key]);
    ui[keys[i % 3]].change();
    const rows = models.map(m => m.rows[i]);
    assert.ok(ui.selection.textContent.startsWith(choice.baseline.attempts + ' attempts per prompt'));
    const sides = rows.flatMap(r => [r.baseline,r.candidate]);
    const max = { accuracy:1, tokens:Math.max(...sides.map(s => s.tokens)),
      perSuccess:Math.max(...sides.map(s => s.perSuccess ?? 0)) };
    for (const [j,card] of ui.models.children.entries()) {
      const row = rows[j];
      assert.ok(content(card).includes(models[j].model));
      assert.ok(content(card).includes(row.lost + (row.lost === 1 ? ' pass lost' : ' passes lost')));
      assert.ok(content(card).includes(row.gained + ' gained'));
      const charts = card.children[1].children;
      for (const [k,key] of ['accuracy','tokens','perSuccess'].entries()) {
        const rects = descendants(charts[k],'rect');
        for (const [side,s] of [row.baseline,row.candidate].entries()) {
          const rect = rects[side];
          assert.equal(rect,bars[6*j + 2*k + side]);
          const width = parseFloat(rect.attributes.width);
          const expected = max[key] === 0 ? 0 : (s[key] ?? 0) / max[key];
          assert.ok(Math.abs(width / 100 - expected) < 1e-10);
          const value = [s.passes + '/' + s.attempts, s.tokens.toLocaleString('en-US'), dollar(s.perSuccess)][k];
          assert.ok(content(charts[k]).includes(value));
        }
      }
      const ledger = content(descendants(card,'table')[0]);
      for (const {input,output,spend} of [row.baseline,row.candidate]) {
        assert.ok(ledger.includes(input.toLocaleString('en-US')));
        assert.ok(ledger.includes(output.toLocaleString('en-US')));
        assert.ok(ledger.includes(dollar(spend)));
      }
      assert.doesNotMatch(content(card), /Infinity|undefined|NaN/);
    }
  }
  ui.reset.click();
  assert.match(ui.selection.textContent,/^64 attempts per prompt/);
  assert.match(content(ui.models.children[0]), /32\.13% lower/);
  assert.match(content(ui.models.children[1]), /32\.08% higher/);
});

test('zero passes keep failed costs visible while leaving unit cost undefined', () => {
  const fixture = structuredClone(data);
  const side = { correct:false, reason:'length', input:100, output:128 };
  for (const model of fixture.models) {
    Object.assign(model.rows[0],summarize([{baseline:side,candidate:side}],rates));
  }
  const ui = page(fixture);
  for (const card of ui.models.children) {
    assert.match(content(card),/2 truncated/);
    assert.match(content(card),/No cost comparison Original — Shorter —/);
    assert.match(content(card),/Estimated spend \$0\.0006120 \$0\.0006120/);
    assert.doesNotMatch(content(card),/undefined|Infinity|NaN/);
    assert.ok(descendants(card,'rect').slice(-2).every(r => r.attributes.width === '0%'));
  }
});

test('local-only data, reduced motion, accessible labels and distinct agent and model links', () => {
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/src="models-data\.js" defer>[\s\S]*src="models\.js" defer>/);
  assert.match(html,/Grok is unmeasured/);
  for (const href of ['../benchmarks/','../reporter/feedback.html','models.csv',
    ...['PORTABLE.md','MODELS.md'].map(p => 'https://github.com/DattaDhebe/ape/blob/main/eval/global/' + p)]) {
    assert.ok(html.includes('href="' + href + '"'));
  }
  assert.match(html,/role="status" aria-atomic="true"/);
  assert.equal([...html.matchAll(/<label>[^<]+<select/g)].length,3);
  assert.match(css,/prefers-reduced-motion:no-preference/);
  assert.match(css,/transition:width/);
  assert.match(css,/max-width:410px/);
  assert.doesNotMatch(script,/innerHTML|fetch\(|XMLHttpRequest|localStorage|sendBeacon|sessionStorage/);
  const ui = page(null);
  assert.ok(!ui.missing.hidden && ui.viewer.hidden);
  const incomplete = page({ ...data, models:[{...models[0], rows:[]}] });
  assert.ok(!incomplete.missing.hidden && incomplete.models.hidden);
});
