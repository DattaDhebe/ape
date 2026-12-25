import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { score } from '../eval/agent/score.mjs';

const read = name => readFileSync(new URL('../docs/reporter/' + name, import.meta.url), 'utf8');
const html = read('changes.html');

function render(apeChanges) {
  class Node {
    children = [];
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    addEventListener(name, handler) { this[name] = handler; }
    setAttribute(key, value) { this[key] = value; }
  }
  const nodes = {};
  for (const [, tag, id, text] of html.matchAll(/(<[^>]*\bid="([^"]+)"[^>]*>)([^<]*)/g)) {
    assert.ok(!Object.hasOwn(nodes, id), 'Duplicate ID ' + id);
    const node = nodes[id] = new Node();
    node.hidden = tag.includes(' hidden');
    node.textContent = text;
    if (tag.startsWith('<select')) node.value = html.split(tag)[1].match(/<option value="([^"]+)"/)[1];
  }
  const document = { getElementById: id => nodes[id], createElement: () => new Node() };
  runInNewContext(read('changes.js'), { document });
  runInNewContext(read('two-checks.js'), { document, apeChanges });
  return nodes;
}

test('the reminder exercise works offline without study data and matches the practice host', () => {
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)" defer>/g)].map(m => m[1]),
    ['changes.js', 'changes-data.js', 'two-checks.js']);
  assert.doesNotMatch(html, /(?:src|rel="stylesheet" href)="https?:/);
  assert.doesNotMatch(read('changes.js') + read('two-checks.js'), /innerHTML|fetch\(|XMLHttpRequest|localStorage/);
  assert.match(html, /github.com\/DattaDhebe\/ape\/tree\/main\/eval\/agent\/changes/);
  const host = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
  const log = execFileSync(process.execPath, [host, '--preview-changes'], { encoding: 'utf8' });
  assert.equal(log.match(/2 total, 1 passed, 1 failed/g).length, 2);
  assert.match(log, /Public case 2 passed before and now fails .*"repeats","expected":3/);
  assert.match(log, /Manual check\r?\n2 passed, 0 failed/);
  const page = render();
  assert.equal(page.dashboard.hidden, true);
  assert.equal(page.fallback.hidden, false);
  assert.equal(page.restore.hidden, false);
  const state = () => ['stage', 'value', 'check', 'count'].map(id => page[id].textContent);
  const initial = state();
  assert.deepEqual(initial, ['First save', '2', 'Fail', '1 of 2']);
  assert.match(page.feedback.textContent, /passed before and now fails/);
  page.restore.click();
  assert.deepEqual(state(), ['Second save', '3', 'Pass', '2 of 2']);
  assert.match(page.feedback.textContent, /manual check/);
  page.restore.click();
  assert.deepEqual(state(), initial);
  assert.match(page.feedback.textContent, /passed before and now fails/);
});

test('combined costs use total spend including failed attempts and refuse missing charges', () => {
  const globals = {};
  runInNewContext(read('changes-data.js'), globals);
  const page = render(globals.apeChanges);
  const set = (id, value) => { page[id].value = value; page[id].change(); };
  assert.match(page.mix.textContent, /2 of 36 correct.*5 of 36 correct.*cannot be compared/);
  set('agent', 'claude');
  assert.match(page.mix.textContent, /8 of 36 correct.*12 of 36 correct.*29\.2% lower/);
  set('workload', 'writing');
  assert.match(page.mix.textContent, /29\.2% lower/);
  set('repeat', '1');
  assert.match(page.mix.textContent, /30\.2% lower/);
  set('repeat', '2');
  assert.match(page.mix.textContent, /28\.1% lower/);
  set('cache', 'cold');
  assert.match(page.mix.textContent, /25\.5% lower/);
  set('repeat', '0');
  assert.match(page.mix.textContent, /27\.2% lower/);
});

// Synthetic charges keep the page checks independent of trial collection.
function report() {
  const data = { results: { observed: {}, cold: {} }, qualifies: { codex: false, claude: false } };
  for (const [band, agents] of Object.entries(data.results)) {
    for (const agent of ['codex', 'claude']) {
      agents[agent] = {};
      for (const task of ['code', 'classification', 'extraction', 'writing']) {
        const rates = { input: 1, cacheRead: band === 'cold' ? 1 : 0.1, cacheWrite: 1.25, output: 4 };
        const trials = [];
        for (const arm of ['baseline', 'optimized']) for (const repeat of [1, 2]) {
          trials.push({ id: 'a', arm, repeat, first: true, success: true, extraCost: 0,
            input: agent === 'codex' ? 500 : 800, output: 20 * repeat, cacheRead: 500, cacheWrite: 0 });
        }
        const group = score({ rates, repeats: 2, uses: 200, ids: ['a'], setup: { baseline: 0, optimized: 0 } }, trials);
        for (const row of [group, ...group.byRepeat]) {
          row.lost = row.gained = 0;
          for (const side of [row.baseline, row.optimized]) {
            const n = side.attempts;
            const active = task === 'code' && side === row.optimized ? n : 0;
            Object.assign(side, { calls: 5 * n, unknownCalls: 0, statuses: { limit: 0, exit: 0 },
              manual: n, attached: active, seen: active, requestedEarly: active, savedChecks: active,
              savedSeen: active, laterSaves: active, after: n, executable: n, strict: n - active,
              inlinePassed: n, consulted: 0, filePassed: 0 });
            if (task === 'code') Object.assign(side, { failedSave: active, changed: active,
              sameTotal: active, notes: active, noticed: active, extraBytes: active * 92 });
          }
        }
        agents[agent][task] = group;
      }
    }
  }
  return data;
}

test('only repairs show case counts, including hidden regressions and missed receipts', () => {
  const data = report();
  const missing = data.results.observed.codex.code.byRepeat[1];
  missing.optimized.noticed = missing.optimized.savedSeen = 0;
  missing.inconclusive = true;
  missing.reasons.push('No receipt for a failed public case in a repeat.');
  const page = render(data);
  assert.equal(page.fallback.hidden, true);
  assert.equal(page.dashboard.hidden, false);
  const set = (id, value) => { page[id].value = value; page[id].change(); };
  const activity = () => page.activity.children.map(tr => tr.children.map(cell => cell.textContent));
  for (const [band, agents] of Object.entries(data.results)) {
    set('cache', band);
    for (const [agent, workloads] of Object.entries(agents)) {
      set('agent', agent);
      for (const [name, group] of Object.entries(workloads)) {
        set('workload', name);
        for (const row of [group, ...group.byRepeat]) {
          set('repeat', String(row.repeat ?? 0));
          assert.equal(page['price-1'].textContent, '$' + row.optimized.costPerSuccess.toFixed(5));
          assert.doesNotMatch(page.matched.textContent + page.basis.textContent + page.mode.textContent, /short.*role/i);
          if (name !== 'code') {
            assert.equal(activity().length, 4);
            assert.match(page.basis.textContent, /same setup/);
            assert.ok(page['manual-note'].hidden);
            continue;
          }
          const notes = activity().filter(([k]) => /First-save checks that failed|Previously passing|New failures|[Ee]xamples/.test(k));
          assert.equal(notes.length, 6);
          assert.deepEqual(notes.map(([, n]) => n), Array(6).fill('0'));
          assert.deepEqual(notes.map(([, , n]) => n), ['failedSave', 'changed', 'sameTotal', 'notes', 'noticed', 'extraBytes']
            .map(k => String(row.optimized[k])));
          if (row === missing) {
            assert.equal(page.verdict.textContent, 'Inconclusive');
            assert.match(page.reasons.textContent, /received no example/);
          }
        }
      }
    }
  }
});
