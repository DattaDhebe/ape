import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { automaticPolicy, deliver } from '../ask.mjs';
import { jsonObject } from '../profiles/json-object.mjs';
import { rawJSON } from '../profiles/raw-json.mjs';
import { otherOutput } from '../profiles/reply-target.mjs';
import { readText, sha256 } from '../eval/run.mjs';
import { protocol, verify } from '../eval/agent/automatic/run.mjs';
import { browserDetector } from '../scripts/export-agent-results.mjs';

const read = async path => JSON.parse(await readText(new URL('../' + path, import.meta.url)));
const answer = '\x60\x60\x60json\n{"owner":"Maya"}\n\x60\x60\x60';
const selected = request => rawJSON(request) && !otherOutput(request);
const groups = [
  ['eval/agent/installed/code-controls.json', 30, 3],
  ['test/fixtures/reply-target.json', 24, 7],
  ['eval/agent/installed/controls.json', 40, 0],
];

test('general launcher and browser distinguish program output from the requested chat format', async t => {
  const browser = runInNewContext(await browserDetector() + '\ndetector', { jsonObject });
  const { guide, plan } = await protocol();
  const cwd = await mkdtemp(join(tmpdir(), 'ape-target-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'AGENTS.md'), guide);
  await writeFile(join(cwd, 'CLAUDE.md'), '@AGENTS.md\n');
  const controls = [
    'Can you get the runner to print only a JSON object on success?',
    'Our worker is meant to emit only a JSON object. Can you spot the issue?',
    'Let the notifier return only a JSON object with keys id and name.',
  ];
  for (const [file, size, before] of groups) {
    const list = await read(file);
    assert.equal(list.length, size);
    assert.equal(list.filter(rawJSON).length, before);
    assert.equal(list.filter(selected).length, 0);
    controls.push(...list);
  }
  assert.equal(new Set(controls).size, controls.length);
  for (const [agent, version] of Object.entries(plan.agents)) {
    const direct = 'Return only a JSON object with key owner. Maya owns the demo.';
    const policy = await automaticPolicy({ agent, version, cwd, request: direct });
    assert.ok(policy);
    const call = { topic: null, tools: policy.toolsHash, guide: policy.guide, developerParts: policy.developerParts };
    const result = { answer, call, runtime: policy.runtime, input: 5200, cacheRead: 0, output: 12, cacheWrite: 0, extraCost: 0 };
    const models = [{ digest: policy.runtime.digest, context_length: 12288 }];
    assert.equal(deliver(policy, direct, result, models).text, '{"owner":"Maya"}');
    for (const body of ['{"owner":"A","owner":"B"}', '{"x":[{"a":3,"\\u0061":4}]}',
      '{"owner":"\\uD800"}', '{"value":1e999}']) {
      const invalid = '\x60\x60\x60json\n' + body + '\n\x60\x60\x60';
      assert.equal(deliver(policy, direct, { ...result, answer: invalid }, models).text, invalid);
      assert.equal(browser.automaticJSON(direct, invalid), invalid);
    }
    for (const request of controls) {
      assert.equal(await automaticPolicy({ agent, version, cwd, request }), null);
      assert.equal(browser.rawJSON(request), false);
      assert.equal(browser.automaticJSON(request, answer), answer);
      if (rawJSON(request)) {
        const stale = { ...policy, requestHash: sha256(request) };
        assert.deepEqual(deliver(stale, request, result, models), { text: answer, eligible: false });
      }
    }
  }
});

test('the veto retains the original 96 measured deliveries and reports reduced language coverage', async () => {
  const study = await protocol();
  const data = await read('eval/agent/automatic/results.json');
  const report = await verify(study, data);
  for (const item of study.items) assert.equal(selected(item.request), rawJSON(item.request));
  for (const views of Object.values(report.results)) {
    for (const { extraction } of Object.values(views)) assert.ok(extraction.meetsTarget && !extraction.inconclusive);
  }
  const panel = await read('test/fixtures/automatic-intent.json');
  assert.equal(panel.filter(t => t.eligible && rawJSON(t.request)).length, 23);
  assert.equal(panel.filter(t => t.eligible && selected(t.request)).length, 20);
  assert.equal(panel.filter(t => !t.eligible && selected(t.request)).length, 0);
});
