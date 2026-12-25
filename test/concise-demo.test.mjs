import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readText, sha256 } from '../eval/run.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { screen, protocol, source } from '../eval/agent/concise/run.mjs';
import { published } from '../eval/agent/concise/score.mjs';
import { comparison } from '../scripts/export-concise.mjs';
import { conciseRole } from '../profiles/concise.mjs';
import { check } from '../eval/agent/commands/audit.mjs';

test('only the verification command and explicit source check changed after collection', async () => {
  const patch = JSON.parse(await source('verification-fix.json'));
  const cli = await source('run.mjs');
  const original = cli.replace('import { verify, record, reviewForm }', 'import { published, record, reviewForm }')
    .replace('verify(study, JSON.parse(await readText(file)))', 'await published()')
    .replace(/    const actual = sha256\(await source\(file\)\);[\s\S]+?\n    \}\n  \}\n  const items =/,
      "    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);\n  }\n  const items =");
  assert.equal(sha256(cli), patch.after);
  assert.equal(sha256(original), patch.before);
  assert.equal(patch.before, (await protocol()).plan.sources['run.mjs']);
  const path = fileURLToPath(new URL('../eval/agent/concise/run.mjs', import.meta.url));
  const output = execFileSync(process.execPath, [path, 'verify'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(output.trim().split(/\r?\n/).length, 30);
});

test('the optional format change and direct command lookup both remain disqualified', async () => {
  const report = await screen();
  assert.equal(report.positives, 20);
  assert.equal(report.negatives, 40);
  assert.equal(report.misses.length, 12);
  assert.deepEqual(report.extra, ['screen-035']);
  const commands = await check();
  assert.equal(commands.test, 4);
  assert.equal(commands.build, 3);
  assert.equal(commands.controls, 60);
  assert.equal(commands.missed.length, 33);
  assert.deepEqual(commands.incorrect, []);
  assert.equal(commands.qualifiedForTrial, false);
});

test('all 64 pairs use one unmodified delivery and the order reverses between repeats', async () => {
  const { blocks, plan, items } = await protocol();
  assert.equal(plan.unwrap, false);
  assert.equal(plan.limit, 1);
  assert.equal(blocks.length, 8);
  for (const [index, block] of blocks.entries()) {
    const pair = blocks[index ^ 1];
    assert.equal(pair.agent, block.agent);
    assert.equal(pair.repeat, block.repeat);
    assert.notEqual(pair.arm, block.arm);
    assert.deepEqual(pair.schedule, block.schedule);
    assert.deepEqual(block.schedule.map(t => t.id).sort(), items.map(t => t.id).sort());
    const reversed = blocks.findIndex(b => b.agent === block.agent && b.repeat !== block.repeat && b.arm === block.arm);
    assert.notEqual(index % 2, reversed % 2);
    assert.deepEqual([...blocks[reversed].schedule].reverse(), block.schedule);
  }
  const data = JSON.parse(await source('evidence.json'));
  assert.equal(data.rows.length, 128);
  for (const r of data.rows) {
    assert.equal(r.changed, false);
    assert.equal(r.first, r.success);
    assert.equal(r.first, r.raw);
    assert.equal(r.calls.length + Number(r.status === 'unmetered'), 1);
  }
});

test('offline cost explorer uses verified measurements and only public synthetic requests', async () => {
  const folder = name => new URL('../docs/concise/' + name, import.meta.url);
  const { plan, items } = await protocol();
  const js = await readText(folder('results.js'));
  assert.equal(js, await comparison());
  const window = {};
  runInNewContext(js, { window }, { timeout: 2000 });
  const result = JSON.parse(JSON.stringify(window.apeConcise));
  assert.deepEqual(result.rates, plan.rates);
  assert.equal(result.role, conciseRole);
  assert.deepEqual(result.groups, await published());
  assert.equal(result.groups.length, 30);
  assert.equal(result.tasks.length, 16);
  for (const [i, t] of result.tasks.entries()) {
    assert.equal(t.request, items[i].request);
    assert.deepEqual(Object.keys(t).sort(), ['id', 'outcomes', 'request', 'workload']);
    assert.equal(t.outcomes.length, 8);
    for (const o of t.outcomes) assert.deepEqual(Object.keys(o).sort(), ['agent', 'arm', 'first', 'repeat']);
  }
  for (const r of result.groups) for (const arm of ['baseline', 'optimized']) {
    const selected = result.tasks.filter(t => r.workload === 'all' || r.workload === t.workload)
      .flatMap(t => t.outcomes).filter(o => o.agent === r.agent && o.arm === arm &&
        (r.repeat === 'all' || o.repeat === r.repeat));
    assert.equal(selected.length, r[arm].attempts);
    assert.equal(selected.filter(o => o.first).length, r[arm].first);
  }
  assert.match(await readText(folder('index.html')), /connect-src 'none'/);
  assert.doesNotMatch(await readText(folder('app.js')), /\b(?:fetch|innerHTML|XMLHttpRequest|sendBeacon|localStorage)\b/);
});
