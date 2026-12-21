import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/handoff/report.mjs';
import { replicateResults } from '../eval/agent/handoff/replication.mjs';
import { render } from '../scripts/export-handoff.mjs';

const source = file => readFileSync(new URL('../docs/accept/' + file, import.meta.url), 'utf8');
const html = source('index.html');

test('the browser publishes only the verified comparisons', async () => {
  assert.equal(source('results.js'), await render());
  assert.match(html, /script src="results.js" defer[\s\S]+script src="evidence.js" defer/);
  assert.match(html, /connect-src 'none'/);
});

function mount(results) {
  const node = () => ({
    children: [], append(child) { this.children.push(child); },
    replaceChildren() { this.children.length = 0; },
    addEventListener(event, fn) { this[event] = fn; },
  });
  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, node()]));
  const get = key => elements.get(key);
  for (const [, id, options] of html.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)) {
    get(id).value = options.match(/value="([^"]+)"/)[1];
  }
  runInNewContext(results + '\n' + source('evidence.js'), {
    window: {}, document: { getElementById: get, createElement: node },
  });
  return get;
}

test('the page switches all 64 views without losing costs, errors or session counts', async () => {
  const get = mount(source('results.js'));
  const stats = (index, column) => String(get('stats').children[index].children[column].textContent);
  const change = (key, value) => { get(key).value = value; get(key).change(); };
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  let n = 0;
  for (const [model, reports] of [['qwen3', await published()], ['coder', await replicateResults()]]) {
    change('model', model);
    for (const report of reports) {
      const id = report.agent + '-' + report.workload;
      assert.ok(html.includes('value="' + id + '"'));
      change('group', id);
      for (const rate of ['discounted', 'full']) {
        change('rate', rate);
        for (const [i, pair] of [report[rate], ...report[rate].rounds].entries()) {
          change('round', i === 0 ? 'all' : String(i));
          for (const [j, a] of [pair.baseline, pair.optimized].entries()) {
            const expected = [a.first, a.success, a.acceptedWrong, a.retries, a.calls,
              Object.values(a.tokens).reduce((x, y) => x + y, 0).toLocaleString('en-US'),
              money(a.retrySpend), money(a.known), money(a.cost)].map(String);
            assert.deepEqual(expected.map((_, index) => stats(index, j + 1)), expected);
          }
          const label = pair.savings === null ? 'Undefined' : pair.savings === 0 ? 'Unchanged' :
            Math.abs(100 * pair.savings).toFixed(1) + '% ' + (pair.savings > 0 ? 'lower' : 'higher');
          assert.equal(get('change').textContent, label);
          const note = get('mistakes').textContent;
          if (!pair.optimized.changed) assert.match(note, /unchanged/);
          else if (pair.optimized.changedWrong) assert.ok(note.includes(pair.optimized.changedWrong + ' of those'));
          else assert.match(note, /Every unwrapped reply passed/);
          assert.ok(get('rule').textContent.startsWith(report.inconclusive ? 'Inconclusive.' :
            report.stretch ? 'Met the 50%' : report.meets ? 'Met the 30%' : 'Missed'));
          n++;
        }
      }
    }
  }
  assert.equal(n, 64);
});

test('a missing data export leaves the live checker independent', () => {
  assert.equal(mount('')('change').textContent, 'Results unavailable');
});
