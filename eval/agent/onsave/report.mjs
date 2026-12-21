import { record as grade, verify as validate } from '../precheck/report.mjs';
import { verifyAttempts } from '../desk/account.mjs';

const saved = a => a.tool === 'write_file' && a.ok;
const code = id => /^onsave-code-0[1-8]$/.test(id);
export const requested = id => code(id) && Number(id.at(-1)) % 2 === 1;
export function verified(tools, manualOnly = false) {
  const last = tools.findLastIndex(saved);
  if (last < 0) return false;
  return !manualOnly && tools[last].checked === 'pass' && tools[last].received === true ||
    tools.slice(last + 1).some(a => a.tool === 'check' && a.ok);
}

function actions(t, arm, item) {
  let received = false, missing = false;
  const tools = t.tools.map(a => {
    if (arm !== 'optimized' || !saved(a)) {
      if (saved(a) && a.bytes !== 6) throw new Error('Unexpected standard save response.');
      return a;
    }
    const { checked, received: seen, ...plain } = a;
    if (checked === 'unavailable') {
      if (Object.hasOwn(a, 'received') || a.bytes !== 6) throw new Error('Invalid withheld result.');
      return plain;
    }
    const sizes = checked === 'pass' ? [Buffer.byteLength('Saved.\nPASS 2 public tests.')] :
      checked === 'fail' ? item.publicTests.map((v, i) =>
        Buffer.byteLength('Saved.\nFAIL public test ' + (i + 1) + ' ' + JSON.stringify(v))) : [];
    if (!sizes.includes(a.bytes) || typeof seen !== 'boolean' || seen && missing || !seen && t.status === 'complete') {
      throw new Error('Invalid automatic test result.');
    }
    received ||= seen;
    missing ||= !seen;
    return plain;
  });
  if (received !== (t.shownAt !== null)) throw new Error('Inconsistent receipt exposure.');
  return tools;
}

// Reuse the original blind grader without giving after-save results credit
// as before-edit source reads. Keep the actual tools and exposures separately.
function project(study, blocks, scored) {
  const items = new Map(study.items.map(t => [t.id, t]));
  return blocks.map((b, i) => ({ ...b, trials: b.trials.map(t => {
    const item = items.get(t.id);
    if (t.shownAt !== null && (study.blocks[i].arm !== 'optimized' || !item?.file || !Number.isSafeInteger(t.shownAt) ||
        t.shownAt < 2 || t.shownAt > t.calls.length)) throw new Error('Invalid metered receipt.');
    if (t.status === 'unmetered') return { ...t, shownAt: null };
    const tools = actions(t, study.blocks[i].arm, item);
    const copy = { ...t, tools, shownAt: null };
    if (scored && code(t.id)) {
      const auto = t.tools.findLast(saved)?.checked;
      if (typeof t.executable !== 'boolean' || t.executable && (t.publicPassed !== true || t.empty) ||
          t.grade !== (t.executable && (!requested(t.id) || verified(t.tools))) ||
          auto === 'pass' && !t.publicPassed || auto === 'fail' && t.publicPassed) {
        throw new Error('Inconsistent saved solution or verification.');
      }
      delete copy.executable;
    }
    return copy;
  }) }));
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs, false), panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      const original = runs[i].trials[j];
      t.shownAt = original.shownAt;
      if (t.status === 'unmetered') continue;
      t.tools = structuredClone(original.tools);
      if (code(t.id)) {
        t.executable = t.grade;
        if (requested(t.id) && !verified(t.tools)) t.grade = t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
}

const count = (rows, f) => rows.filter(f).length;
function checks(rows) {
  const known = rows.filter(t => t.status !== 'unmetered');
  const saves = known.flatMap(t => t.tools.filter(saved));
  const subset = matches => count(rows, t => t.pass && matches(t.id));
  return {
    runs: count(saves, a => a.checked), passed: count(saves, a => a.checked === 'pass'),
    failed: count(saves, a => a.checked === 'fail'), unavailable: count(saves, a => a.checked === 'unavailable'),
    received: count(saves, a => a.received), executable: count(known, t => t.executable),
    verified: count(known, t => verified(t.tools)), missed: count(known, t => t.executable && !t.grade),
    manual: count(known, t => t.pass && (!requested(t.id) || verified(t.tools, true))),
    asked: subset(requested), implicit: subset(id => !requested(id)), named: subset(id => Number(id.at(-1)) <= 4),
    unnamed: subset(id => Number(id.at(-1)) > 4),
  };
}

export function verify(study, data) {
  const blocks = project(study, data.blocks, true);
  validate(study, { ...data, blocks });
  // Account directly with the frozen attempt meter. Its read-only hook
  // eligibility rule does not apply to a receipt following a write.
  const plain = blocks.map(b => ({ ...b, trials: b.trials.map(({ shownAt, consulted, publicPassed, problem, ...t }) => t) }));
  const report = verifyAttempts(study, { ...data, blocks: plain });
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        const trials = data.blocks.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
          trials.filter(t => t.id.startsWith('onsave-' + name + '-')).map(t => ({ ...t, arm, repeat })));
        const key = t => t.repeat + '/' + t.id;
        const base = new Set(trials.filter(t => t.arm === 'baseline' && t.pass).map(key));
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = trials.filter(t => t.arm === arm && (row === group || row.repeat === t.repeat));
            Object.assign(row[arm], {
              shown: count(rows, t => t.shownAt !== null),
              gained: count(rows, t => t.pass && !base.has(key(t))), lost: count(rows, t => !t.pass && base.has(key(t))),
              publicPassed: count(rows, t => t.publicPassed === true), publicFailed: count(rows, t => t.publicPassed === false),
              checks: checks(rows),
            });
          }
          if (!row.optimized.shown) {
            row.meetsTarget = false;
            row.inconclusive = true;
            row.reasons.push('No metered automatic check result.');
          }
          for (const field of ['executable', 'asked', 'implicit', 'named', 'unnamed']) {
            if (name === 'code' && row.optimized.checks[field] < row.baseline.checks[field]) {
              row.meetsTarget = false;
              row.reasons.push('Fewer passes on ' + field + ' repairs.');
            }
          }
        }
        if (group.byRepeat.some(r => r.inconclusive)) group.inconclusive = true;
        if (group.inconclusive || group.byRepeat.some(r => !r.meetsTarget)) group.meetsTarget = false;
        if (!group.meetsTarget) report.qualifies[agent] = false;
      }
    }
  }
  return report;
}
