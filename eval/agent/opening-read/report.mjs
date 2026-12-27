// Adapted from ../grounded/report.mjs. A local read has at=0 and no
// provider charge. Keep the same independent file, test and writing grades.
import { select } from './dispatch.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { categories } from '../checked/diagnose.mjs';
import { gradeCode } from '../code-grade.mjs';
import { verifyAttempts } from '../desk/account.mjs';
import { record as grade } from '../desk/report.mjs';
import { verifiedFix } from '../suite/report.mjs';
import { targetFor } from '../listing/policy.mjs';

const known = t => t.status !== 'unmetered';
const saved = a => a.tool === 'write_file' && a.ok;
const lookup = a => ['read_file', 'search'].includes(a.tool) && a.ok && a.bytes > 0;
const early = t => /[135]$/.test(t.id);
const count = (rows, test) => rows.filter(test).length;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));
const has = (a, key) => Object.hasOwn(a, key);
const sides = ['baseline', 'optimized'];

// Execution order alone cannot establish that the caller knew of a failure
// before editing. A parallel check and save are both proposed on the same call.
function timely(t) {
  const first = t.tools.findIndex(saved);
  if (first < 0) return t;
  return { ...t, tools: t.tools.map((a, i) =>
    i < first && a.receivedAt > t.tools[first].at ? { ...a, received: false } : a) };
}

function project(t, item, scored, arm) {
  if (!item || t.id !== item.id || Array.isArray(t) || !dense(t.calls)) throw new Error('Unexpected attempt.');
  const { id, status, calls, problem } = t;
  // The shared account validator checks all other usage fields and the
  // context ceiling. This study also caps each known call, including any
  // charges preceding a provider interruption.
  if (t.calls.some(call => call.output > 2048)) throw new Error('Exceeded the 2048-token output limit.');
  if (!known(t)) {
    if (!categories.includes(problem) || !same(t, { id, status, calls, problem })) {
      throw new Error('Invalid interruption.');
    }
    return { id, status, calls };
  }
  const code = item.workload === 'code';
  const target = targetFor(item);
  const total = code ? item.report === 'focus' ? 8 : 57 : 6;
  const listing = Buffer.byteLength(Object.keys(item.files).sort().join('\n'));
  const approved = arm === 'optimized' && select(item.request, item.files);
  if (approved && !(t.tools?.[0]?.tool === 'read_file' && t.tools[0].at === 0 && t.tools[0].ok &&
      t.tools[0].source === true && approved.path === target &&
      t.tools[0].bytes === Buffer.byteLength(item.files[target]))) throw Error('Missing or invalid initial read.');
  let previous = 0, passes = code ? total - 1 : total, edited = false;
  if (!dense(t.tools)) throw new Error('Invalid history.');
  const tools = t.tools.map((a, i) => {
    const { tool, at, ok, bytes, received, receivedAt } = a;
    if (Array.isArray(a) || !Number.isSafeInteger(at) || at < (approved && !i ? 0 : 1) || at < previous || at > calls.length ||
        !Number.isSafeInteger(bytes) || bytes < 0 || typeof ok !== 'boolean') throw new Error('Invalid tool action.');
    previous = at;
    const expected = { tool, at, ok, bytes };
    if (tool === 'list_files' && ok && bytes !== listing) throw new Error('Wrong listing size.');
    if (has(a, 'source')) {
      if (!target || !lookup(a)) throw new Error('Invalid source lookup.');
      expected.source = true;
    }
    if (saved(a)) {
      if (!code || bytes !== Buffer.byteLength('Saved.')) throw new Error('Invalid save.');
      passes = undefined;
      edited = true;
    }
    if (tool === 'check' && (ok || has(a, 'passes'))) {
      if (!bytes || !Number.isSafeInteger(a.passes) || a.passes < total - 2 || a.passes > total ||
          ok !== (a.passes === total) || passes !== undefined && passes !== a.passes) {
        throw new Error('Invalid or inconsistent test result.');
      }
      expected.passes = passes = a.passes;
    }
    if (expected.source || has(expected, 'passes')) {
      if (typeof received !== 'boolean' || (received ?
        !Number.isSafeInteger(receivedAt) || receivedAt <= at || receivedAt > calls.length :
        receivedAt !== null)) throw new Error('Invalid receipt.');
      Object.assign(expected, { received, receivedAt });
    }
    if (!same(a, expected)) throw new Error('Unexpected tool fields.');

    // Project only received target reads onto the frozen workspace grader.
    // Keep the original action history for tool counts and public evidence.
    if (!code && (lookup(a) || tool === 'check')) return { tool, ok: !!a.source && !!received, bytes };
    return { tool, ok, bytes };
  });
  if (!scored) {
    if (!same(t, { id, status, tools: t.tools, calls, answer: t.answer })) throw new Error('Unexpected raw fields.');
    return { ...t, tools };
  }
  const { executable, publicPassed, ...copy } = t;
  if (has(t, 'executable') !== code || (edited ? typeof publicPassed !== 'boolean' ||
      passes !== undefined && (passes === total) !== publicPassed : publicPassed !== null)) {
    throw new Error('Invalid public grade.');
  }
  if (code && (typeof executable !== 'boolean' || t.empty === edited || executable && !publicPassed ||
      t.grade !== verifiedFix(timely(t)))) throw new Error('Invalid verified repair.');
  return { ...copy, tools };
}

function prepare(study, blocks, scored) {
  if (!dense(blocks) || blocks.length !== study.blocks.length) throw new Error('Missing study blocks.');
  const items = new Map(study.items.map(t => [t.id, t]));
  const clean = blocks.map((b, i) => {
    const { arm, schedule } = study.blocks[i];
    if (!['baseline', 'counts', 'optimized'].includes(arm) || Array.isArray(b) ||
        !dense(b.trials) || b.trials.length !== schedule.length ||
        (scored ? b.arm !== arm : !same(Object.keys(b), ['trials']))) throw new Error('Invalid grounded block.');
    const trials = b.trials.map((t, j) => project(t, items.get(schedule[j].id), scored, arm));
    return { ...b, trials };
  });
  return { items, clean };
}

export async function record(study, runs, panel) {
  const { items, clean } = prepare(study, runs, false);
  // Grade the three setups together so every distinct writing answer has
  // just one anonymous vote index. Restore interrupted attempts in place.
  const blocks = study.blocks.map((b, i) => ({
    ...b, schedule: b.schedule.filter((_, j) => known(clean[i].trials[j])),
  }));
  const complete = clean.map(b => ({ trials: b.trials.filter(known) }));
  const data = await grade({ ...study, blocks }, complete, panel);
  for (const [i, b] of data.blocks.entries()) {
    const graded = b.trials.values();
    b.trials = [];
    for (const raw of runs[i].trials) {
      if (!known(raw)) {
        b.trials.push(structuredClone(raw));
        continue;
      }
      const t = graded.next().value;
      const item = items.get(t.id);
      t.tools = structuredClone(raw.tools);
      t.publicPassed = t.tools.some(saved) ? await gradeCode(raw.answer, item.publicTests) : null;
      if (item.workload === 'code') {
        t.executable = t.grade;
        t.grade = verifiedFix(timely(t));
        t.pass &&= t.grade;
      }
      b.trials.push(t);
    }
  }
  verify(study, data);
  return data;
}

function activity(rows, items, code) {
  const sessions = rows.filter(known);
  const actions = sessions.flatMap(t => t.tools);
  const checks = actions.filter(a => has(a, 'passes'));
  const checked = a => a.tool === 'check' && a.received;
  const source = a => a.source && a.received;
  const consulted = t => t.tools.some(source);
  const firstRead = t => t.tools[0]?.tool === 'read_file' && t.tools[0].source;
  const inline = t => items.get(t.id).inline;
  // Track correctness even when a document-dependent answer lacked evidence.
  // A correct guess stays a failure. Interrupted attempts have no known grade.
  function diagnostics(subset) {
    const complete = subset.filter(known);
    return {
      correct: count(complete, t => t.grade),
      correctWithoutSource: count(complete, t => !code && !inline(t) && t.grade && !consulted(t)),
      consulted: count(complete, consulted),
      firstReads: count(complete, firstRead),
    };
  }
  const named = t => items.get(t.id).request.includes(items.get(t.id).file);
  const subsets = code ? { beforeAndAfter: early, afterOnly: t => !early(t), named, unnamed: t => !named(t) } :
    { selfContained: inline, document: t => !inline(t) };
  const split = Object.fromEntries(Object.entries(subsets).map(([key, select]) => {
    const subset = rows.filter(select);
    return [key, { attempts: subset.length, first: count(subset, t => t.pass), ...diagnostics(subset) }];
  }));
  const toolCounts = Object.fromEntries(['list_files', 'read_file', 'search', 'write_file', 'check', 'invalid']
    .map(key => [key, count(actions, a => a.tool === key)]));
  return {
    split, toolCounts, toolFailures: count(actions, a => !a.ok),
    modelReads: count(sessions, t => t.tools.some(lookup)),
    noLookup: count(sessions, t => !code && !inline(t) && !t.tools.some(lookup)),
    hostReads: count(sessions, t => t.tools[0]?.at === 0),
    listed: count(sessions, t => t.tools[0]?.tool === 'list_files' && t.tools[0].ok),
    ...diagnostics(rows),
    reads: count(actions, a => a.source), receivedReads: count(actions, source),
    checks: checks.length, delivered: count(checks, a => a.received),
    executable: count(sessions, t => t.executable),
    before: count(sessions.filter(early), t => {
      const first = t.tools.find(saved);
      return first && t.tools.some(a => checked(a) && !a.ok && a.receivedAt <= first.at);
    }),
    after: count(sessions, t => {
      const last = t.tools.findLastIndex(saved);
      return last >= 0 && t.tools.slice(last + 1).some(a => checked(a) && a.ok);
    }),
  };
}

function compare(study, data, { items, clean }, arms) {
  const schedule = [], blocks = [], indices = new Map();
  for (const [i, block] of study.blocks.entries()) {
    if (!arms.includes(block.arm)) continue;
    const arm = sides[arms.indexOf(block.arm)];
    schedule.push({ ...block, arm });
    const trials = clean[i].trials.map(t => {
      if (!has(t, 'review')) return t;
      if (!indices.has(t.review)) indices.set(t.review, indices.size);
      return { ...t, review: indices.get(t.review) };
    });
    blocks.push({ ...clean[i], arm, trials });
  }
  const reviews = [...indices.keys()].map(id => data.reviews[id]);
  const report = verifyAttempts({ ...study, blocks: schedule }, { blocks, reviews });
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          const [left, right] = arms.map((arm, k) => {
            const rows = data.blocks.filter(b => b.arm === arm && b.agent === agent &&
              (row === group || b.repeat === row.repeat)).sort((a, b) => a.repeat - b.repeat)
              .flatMap(b => b.trials)
              .filter(t => items.get(t.id).workload === workload);
            Object.assign(row[sides[k]], activity(rows, items, workload === 'code'));
            return rows;
          });
          if (!same(left.map(t => t.id), right.map(t => t.id))) throw new Error('Mismatched projects.');
          row.lost = count(left, (t, i) => t.pass && !right[i].pass);
          row.gained = count(right, (t, i) => t.pass && !left[i].pass);
          if (row.lost) row.reasons.push('A matched first pass was lost.');
          if (row.optimized.executable < row.baseline.executable) row.reasons.push('Fewer working repairs.');
          row.meetsTarget &&= !row.inconclusive && !row.reasons.length;
        }
        if (group.byRepeat.some(r => r.inconclusive || r.meetsTarget !== group.meetsTarget)) group.inconclusive = true;
        group.meetsTarget &&= !group.inconclusive && group.byRepeat.every(r => r.meetsTarget);
      }
    }
  }
  for (const agent of Object.keys(report.qualifies)) {
    report.qualifies[agent] = Object.values(report.results).every(band =>
      Object.values(band[agent]).every(g => g.meetsTarget)) && !study.screen.wrong && !study.screen.falseSelections;
  }
  return report;
}

export function verify(study, data) {
  if (Array.isArray(data) || !same(Object.keys(data).sort(), ['blocks', 'reviews']) ||
      !dense(data.reviews)) throw new Error('Unexpected grounded evidence.');
  const projected = prepare(study, data.blocks, true);
  const used = new Set();
  for (const block of projected.clean) for (const t of block.trials) {
    if (!has(t, 'review')) continue;
    if (!Number.isSafeInteger(t.review) || t.review < 0 || t.review >= data.reviews.length) {
      throw new Error('Invalid review index.');
    }
    used.add(t.review);
  }
  if (used.size !== data.reviews.length) throw new Error('Unused writing votes.');
  const main = compare(study, data, projected, ['baseline', 'optimized']);
  const change = compare(study, data, projected, ['counts', 'optimized']);
  const guide = compare(study, data, projected, ['baseline', 'counts']);
  const release = Object.keys(main.qualifies).every(a => main.qualifies[a] && change.qualifies[a]);
  return { ...main, guide, change, release };
}
