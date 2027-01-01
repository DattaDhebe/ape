import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { artifacts } from '../eval/agent/library/report.mjs';
import { layout } from '../eval/agent/library/layout.mjs';
import data from '../docs/scope/library-data.mjs';

const source = file => readText(new URL('../eval/agent/library/' + file, import.meta.url));
const evidence = JSON.parse(await source('evidence.json'));
const subset = (agent, arm) => evidence.rows.filter(r => r.agent === agent && r.arm === arm);

test('the library comparison reproduces all published files and the frozen trial order', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [name, content] of files) assert.equal(await source(name), content, name);
  assert.deepEqual(data, { rows: evidence.rows });
  assert.ok(evidence.rows.every(r => r.matched && r.failure === null));
  assert.equal(evidence.rows.flatMap(r => r.calls).length, 282);
  assert.equal(evidence.rows.filter(r => r.workload === 'writing' && r.passed).length, 0);
  const [one, two, three] = evidence.ballots;
  assert.equal(Object.keys(one).length, 19);
  assert.deepEqual(one, two);
  assert.deepEqual(one, three);
});

test('independent totals include all charges and show how unchanged Codex accuracy hides lost passes', () => {
  const cases = [
    ['codex', 'baseline', 4, 483601, 0.15190870, 0.50077300],
    ['codex', 'scoped', 3, 258741, 0.07590900, 0.27140700],
    ['codex', 'optimized', 4, 316411, 0.09373210, 0.33219700],
    ['claude', 'baseline', 12, 263776, 0.15185650, 0.28302700],
    ['claude', 'scoped', 4, 178637, 0.10652030, 0.19885400],
    ['claude', 'optimized', 2, 140879, 0.10007780, 0.15521000],
  ];
  for (const [agent, arm, passes, tokens, cost, full] of cases) {
    const rows = subset(agent, arm);
    assert.equal(rows.length, 24);
    assert.equal(rows.filter(r => r.passed).length, passes);
    let total = 0, discounted = 0, regular = 0;
    for (const { input, cacheWrite, cacheRead, output, extraCost } of rows.flatMap(r => r.calls)) {
      const base = input + 1.25 * cacheWrite + 4 * output;
      total += input + cacheWrite + cacheRead + output;
      discounted += (base + cacheRead / 10) / 1e6 + extraCost;
      regular += (base + cacheRead) / 1e6 + extraCost;
    }
    assert.equal(total, tokens);
    assert.ok(Math.abs(discounted - cost) < 1e-10 && Math.abs(regular - full) < 1e-10);
  }
  for (const agent of ['codex', 'claude']) {
    const baseline = subset(agent, 'baseline');
    const overview = subset(agent, 'optimized');
    const passed = (list, row) => list.find(r => r.id === row.id && r.round === row.round).passed;
    const lost = baseline.filter(r => r.passed && !passed(overview, r)).map(r => r.id);
    const gained = overview.filter(r => r.passed && !passed(baseline, r)).map(r => r.id);
    if (agent === 'codex') {
      assert.deepEqual(lost, ['extraction-fr', 'extraction-fr']);
      assert.deepEqual(gained, ['classification-en', 'classification-en']);
    } else {
      assert.equal(lost.length, 10);
      assert.deepEqual(gained, []);
    }
  }
});

test('opening guides and exact extraction outcomes reproduce the post-study visibility check', async () => {
  const tasks = JSON.parse(await source('requests.json')).filter(t => t.workload === 'extraction');
  const groups = { full: [], visible: [], absent: [] };
  for (const row of evidence.rows.filter(r => r.workload === 'extraction')) {
    const { cwd, expected } = tasks.find(t => t.id === row.id);
    const { root, sections } = layout(row.agent, row.arm);
    const local = sections.find(s => s.path === cwd)?.text ?? '';
    const visible = root.includes(expected) || local.includes(expected);
    assert.equal(visible, row.arm === 'baseline' || row.language === 'es', row.id);
    if (!visible) assert.deepEqual(row.tools, []);
    groups[row.arm === 'baseline' ? 'full' : visible ? 'visible' : 'absent'].push(row);
  }
  const results = rows => [rows.filter(r => r.passed).length, rows.length];
  assert.deepEqual(results(groups.full), [10, 12]);
  assert.deepEqual(results(groups.visible), [8, 8]);
  assert.deepEqual(results(groups.absent), [0, 16]);
});

test('tool use and final checks explain which work was completed', () => {
  const withFolders = evidence.rows.filter(r => r.active);
  const other = withFolders.filter(r => r.workload !== 'code');
  assert.equal(other.length, 72);
  assert.equal(other.flatMap(r => r.tools).length, 0);
  assert.equal(withFolders.reduce((s, r) => s + r.references, 0), 8);
  const fixes = (agent, arm) => {
    const rows = subset(agent, arm).filter(r => r.workload === 'code' && r.working);
    return [rows.length, rows.filter(r => r.passed).length, rows.filter(r => !r.verified).length,
      rows.filter(r => r.verified && r.status === 'limit').length];
  };
  assert.deepEqual(fixes('codex', 'baseline'), [5, 0, 3, 2]);
  assert.deepEqual(fixes('codex', 'optimized'), [3, 0, 2, 1]);
  assert.deepEqual(fixes('claude', 'baseline'), [4, 4, 0, 0]);
  assert.deepEqual(fixes('claude', 'optimized'), [2, 0, 2, 0]);
});
