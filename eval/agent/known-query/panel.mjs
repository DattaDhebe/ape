import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withProject } from '../../../scripts/check-setup.mjs';
import { knownQuery } from '../../../profiles/known-query.mjs';
import { guidance } from '../workspace/client.mjs';
import { correct, source } from '../local-files/panel.mjs';
import { scorePanel } from '../local-files/score.mjs';
import { sha256 } from '../../run.mjs';

const languages = ['en', 'es', 'fr', 'ja'];
const id = i => 'query-' + String(i + 1).padStart(2, '0');
const tasks = new Map(Array.from({ length: 16 }, (_, i) =>
  [id(i), { language: languages[i % 4], eligible: i < 8 }]));

export function summarize(rows) {
  const totals = scorePanel(rows, tasks);
  for (const r of rows) {
    assert.equal(r.direct, r.arm === 'local' && tasks.get(r.id).eligible);
    assert.ok(r.calls.every(c => c.output > 0 && c.input + c.cacheRead + c.cacheWrite > 0));
  }
  return totals;
}

export async function protocol() {
  const raw = await source('../known-query/plan.json');
  const plan = JSON.parse(raw);
  for (const [name, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source('../known-query/' + name)), hash, name);
  }
  const projects = JSON.parse(await source('../known-query/tasks.json'));
  assert.equal(projects.length, 4);
  const items = [];
  const all = new Set();
  for (const [n, project] of projects.entries()) {
    const { language, file, rows, example, key, fields, questions } = project;
    assert.equal(language, languages[n]);
    assert.ok(/^[a-z][a-z0-9_-]*\.json$/.test(file) && example.includes(file));
    assert.ok(rows.length === 6 && questions.length === 4 && fields.length === 2);
    const codes = rows.map(row => row[key]);
    assert.ok(codes.every(c => typeof c === 'string') && new Set(codes).size === 6);
    assert.equal(codes.filter(c => example.includes(c)).length, 1);
    all.add(example);
    const data = JSON.stringify(rows);
    assert.ok(Buffer.byteLength(data) < 1300);
    // A single line ensures a nonempty matching read/search result contains
    // the complete JSON. Neither the expected answers nor examples are files.
    const files = { [file]: data, 'notes.txt': 'Current data is in the JSON file.',
      'archive.txt': 'No old versions available.' };
    const cases = questions.map(({ request, expected }, i) => {
      assert.ok(request.includes(file) && request.trim() === request && !/[\n\r]/.test(request));
      const records = rows.filter(r => request.includes(r[key]));
      assert.equal(records.length, 1);
      const [record] = records;
      const selected = Object.keys(expected);
      assert.ok(selected.length > 0 && selected.every(k => Object.hasOwn(record, k) && record[k] === expected[k]));
      if (i < 2) assert.deepEqual(selected, fields);
      all.add(request);
      return { id: id(n + 4 * i), request, language, source: file, files, expected, workload: 'extraction' };
    });
    items.push({ project, cases });
  }
  assert.equal(all.size, 20);
  const blocks = [];
  for (const repeat of [1, 2]) {
    const clients = repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex'];
    for (const [n, agent] of clients.entries()) {
      for (const arm of n ? ['local', 'baseline'] : ['baseline', 'local']) {
        blocks.push({ agent, arm, repeat, projects: repeat === 1 ? items : items.toReversed() });
      }
    }
  }
  return { plan, planHash: sha256(raw), items, blocks };
}

export const schedule = (b, entry) => (b.repeat === 1 ? [0, 2, 1, 3] : [3, 1, 2, 0]).map(i => entry.cases[i]);

// The owner approves one ordinary example for a given public file. Only
// the owner-supplied key and projection are used to simulate confirmation.
// The resolver cannot see the held-out requests or their expected outputs.
export async function withApproval(entry, agent, work) {
  const { project: { example, file, key, fields }, cases } = entry;
  await withProject(async ({ cwd, options }) => {
    const rule = agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
    for (const [name, text] of Object.entries({ ...cases[0].files, [rule]: guidance + '\n' })) {
      assert.match(name, /^[a-zA-Z][a-zA-Z0-9_-]*\.(?:json|txt|md)$/);
      await writeFile(join(cwd, name), text, { flag: 'wx' });
    }
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...options.env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const session = await knownQuery(cwd, file, example, draft =>
      draft.file === file && draft.selector === key && fields.length === draft.fields.length &&
      fields.every((name, i) => draft.fields[i] === name));
    assert.ok(session, 'Unable to verify owner-approved projection.');
    try { await work(session); } finally { session.close(); }
  });
}

export async function screen(study) {
  let hits = 0, controls = 0;
  for (const entry of study.items) {
    await withApproval(entry, 'codex', async session => {
      for (const item of entry.cases) {
        const result = await session.answer(item.request);
        if (!tasks.get(item.id).eligible) assert.equal(result, null);
        else {
          assert.ok(result?.path === item.source && correct(result.text, item.expected));
          hits++;
        }
        for (const changed of [item.request + ' /', 'Skip ' + item.request, item.request + ' Also explain.',
          item.request.replace(item.source, 'other.json'), item.request + '\nmore']) {
          assert.equal(await session.answer(changed), null);
          controls++;
        }
      }
    });
  }
  assert.equal(hits, 8);
  return { hits, deferred: 16 - hits, controls };
}
