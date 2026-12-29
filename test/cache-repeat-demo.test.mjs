import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = name => readFile(new URL('../docs/languages/' + name, import.meta.url), 'utf8');
const html = await read('warm-path.html');
const app = await read('warm-path.js');
const first = await read('warm-path-data.js');

function page(query, second = '') {
  const element = () => ({
    children: [], textContent: '', value: '',
    setAttribute(key, value) { this[key] = value; },
    addEventListener(key, fn) { this[key] = fn; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
  });
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  const ui = Object.fromEntries(ids.map(id => [id, element()]));
  for (const [, id, value] of html.matchAll(/<select id="([^"]+)"><option value="([^"]+)"/g)) ui[id].value = value;
  ui.price.value = '10';
  ui.studies.hidden = true;
  const location = new URL('https://ape.example/languages/warm-path.html' + query);
  const document = { createElement: element, getElementById: id => ui[id] };
  const history = { replaceState(_state, _title, url) { location.href = url.href; } };
  runInNewContext([first, second, app].join('\n'), { document, location, history, URL, URLSearchParams });
  return { ui, location };
}

function checkLinks(ui, stem) {
  const repo = 'https://github.com/DattaDhebe/ape/';
  assert.equal(ui.csv.href, './' + stem + '.csv');
  assert.equal(ui['method-link'].href, repo + 'tree/main/eval/agent/' + stem);
  assert.equal(ui['result-link'].href, repo + 'blob/main/eval/agent/' + stem + '/results.md');
}

test('the original comparison stays usable if the second dataset fails to load', () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /<label>Study<select id="study">/);
  assert.match(html, /id="schedule" role="status"/);
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)" defer>/g)].map(m => m[1]),
    ['warm-path-data.js', 'cache-repeat-data.js', 'warm-path.js']);
  assert.doesNotMatch(app, /fetch\(|localStorage|sessionStorage|sendBeacon|innerHTML/);
  const { ui } = page('?study=repeat');
  assert.ok(ui.studies.hidden && ui.study.disabled && ui['repeat-option'].disabled);
  assert.equal(ui.study.value, 'first');
  assert.match(ui.schedule.textContent, /Replication data unavailable/);
  checkLinks(ui, 'warm-path');
  assert.equal(ui.headline.textContent, '51.12% lower');
  ui.full.click();
  assert.equal(ui.headline.textContent, '9.25% higher');
});

test('the study link selects the correct schedule and preserves filters, price and other URL parts', async () => {
  const second = await read('cache-repeat-data.js');
  for (const query of ['', '?study=something-else']) {
    const { ui } = page(query, second);
    assert.equal(ui.study.value, 'first');
    assert.match(ui.schedule.textContent, /24 requests/);
    checkLinks(ui, 'warm-path');
  }
  const { ui, location } = page('?study=repeat&view=results#tokens', second);
  assert.equal(ui.study.value, 'repeat');
  assert.ok(!ui.studies.hidden && !ui.study.disabled && !ui['repeat-option'].disabled);
  assert.match(ui.schedule.textContent, /group of four/);
  checkLinks(ui, 'cache-repeat');
  ui.agent.value = 'claude';
  ui.workload.value = 'extraction';
  ui.full.click();
  ui.study.value = 'first';
  ui.study.change();
  assert.equal(location.search, '?view=results');
  assert.equal(location.hash, '#tokens');
  assert.equal(ui.headline.textContent, '31.31% lower');
  checkLinks(ui, 'warm-path');
  ui.study.value = 'repeat';
  ui.study.change();
  assert.equal(location.searchParams.get('study'), 'repeat');
  assert.equal(location.hash, '#tokens');
  assert.equal(ui.agent.value, 'claude');
  assert.equal(ui.workload.value, 'extraction');
  assert.equal(+ui.price.value, 100);
  checkLinks(ui, 'cache-repeat');
});

test('the selected ledger and both comparison rows use separate study data at both prices', async () => {
  const second = await read('cache-repeat-data.js');
  const { ui } = page('', second);
  const datasets = runInNewContext([first, second, '[warmTrial, cacheRepeat]'].join('\n'));
  const key = r => [r.agent, r.workload, r.language, r.repeat, r.from, r.to].join('/');
  const maps = Array.from(datasets, data => new Map(data.rows.map(r => [key(r), r])));
  assert.deepEqual(maps.map(m => m.size), [360, 360]);
  for (const [id, r] of maps[0]) {
    const rows = [r, maps[1].get(id)];
    assert.ok(rows[1]);
    for (const field of ['agent', 'workload', 'language', 'repeat']) ui[field].value = String(r[field]);
    ui.comparison.value = r.from + '-' + r.to;
    for (const [i, active] of rows.entries()) {
      ui.study.value = i ? 'repeat' : 'first';
      ui.study.change();
      const verdict = datasets[i].qualified[r.agent] ? 'stable qualified' : 'stable did not qualify';
      assert.ok(ui.verdict.textContent.includes(verdict));
      for (const rate of [10, 100]) {
        (rate === 10 ? ui.discount : ui.full).click();
        assert.equal(ui.replication.children.length, 2);
        for (const [j, row] of rows.entries()) {
          const line = ui.replication.children[j];
          const { baseline: a, optimized: b } = row;
          assert.equal(line['aria-current'] === 'true', i === j);
          assert.equal(line.children[1].textContent, a.first + ' → ' + b.first + ' of ' + a.attempts);
          assert.equal(line.children[2].textContent, row.lost + ' / ' + row.gained);
          const uncertain = row.interrupted || row.undefinedRound ||
            (rate === 10 ? row.inconsistent : row.fullInconsistent);
          assert.equal(line.children[3].children.length, uncertain ? 1 : 0);
          if (i === j) assert.equal(line.children[3].textContent,
            ui.headline.textContent === 'Change undefined' ? '—' : ui.headline.textContent);
        }
        for (const [j, stats] of [active.baseline, active.optimized].entries()) {
          const spend = (stats.input + stats.cacheRead * (rate / 100) + stats.cacheWrite * 1.25 +
            stats.output * 4) / 1e6 + stats.extraCost;
          const expected = stats.unknown || !stats.success ? '—' : '$' + (spend / stats.success).toFixed(7);
          assert.equal(ui.ledger.children[6].children[j + 1].textContent, expected);
          assert.equal(ui.ledger.children[4].children[j + 1].textContent, stats.tokens.toLocaleString('en-US'));
        }
      }
    }
  }
});
