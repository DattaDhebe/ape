// Retrospective timing analysis. No client received these cues.
import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

// Each verified repair has one fixed suite and one authorized file. Look only
// at executed actions. Receipt credit can depend on later identical replies.
export function firstCue(tools, timing) {
  if (timing !== 'early' && timing !== 'delayed') throw new Error('Unknown cue timing.');
  let previous, savedAt, failedSaves = 0;
  for (const action of tools) {
    const ran = action.tool === 'check' && Number.isSafeInteger(action.passes);
    const afterSave = ran && action.via === 'save' && savedAt !== undefined && action.at === savedAt;
    if (savedAt !== undefined && !afterSave) {
      // Never compare across an unchecked change.
      previous = undefined;
      failedSaves = 0;
    }
    savedAt = action.tool === 'write_file' && action.ok ? action.at : undefined;
    if (!ran) continue; // A rejected request produces no test result.
    if (afterSave) {
      failedSaves = action.ok ? 0 : failedSaves + 1;
      const stalled = !action.ok && previous?.ok === false && action.passes <= previous.passes;
      if (timing === 'early' ? stalled : failedSaves === 2) return action;
    }
    // A manual run or initial read can supply the comparison for early
    // feedback. Only attached save checks count toward the delayed cue.
    previous = action;
  }
  return null;
}

function price(usage, rates, spend) {
  const laterSpend = usage.extraCost + Object.entries(rates)
    .reduce((n, [key, rate]) => n + rate * usage[key], 0) / 1e6;
  return { spend, laterSpend, share: spend ? laterSpend / spend : null };
}

export function opportunity(study, data) {
  const { results } = verify(study, data);
  const repairs = new Set(study.items.filter(t => t.workload === 'code').map(t => t.id));
  const rows = [];
  for (const [agent, { code }] of Object.entries(results.observed)) {
    const cold = results.cold[agent].code;
    for (const group of [...code.byRepeat, code]) {
      const repeat = group.repeat ?? 'both';
      const full = group === code ? cold : cold.byRepeat.find(g => g.repeat === repeat);
      const { attempts, calls, unknownCalls, variableCost } = group.optimized;
      const trials = data.blocks.filter(b => b.agent === agent && b.arm === 'optimized' &&
        (repeat === 'both' || b.repeat === repeat)).flatMap(b => b.trials.filter(t => repairs.has(t.id)));
      if (unknownCalls || trials.length !== attempts) throw new Error('Need complete automatic repair records.');
      for (const timing of ['early', 'delayed']) {
        const hits = trials.map(t => ({ trial: t, cue: firstCue(t.tools, timing) })).filter(h => h.cue);
        // at is one-based. The host can add feedback only after the call
        // proposing that edit. Never count it or assume a later call saw it.
        const later = hits.flatMap(({ trial, cue }) => trial.calls.slice(cue.at));
        const laterUsage = Object.fromEntries(['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost']
          .map(key => [key, later.reduce((sum, call) => sum + call[key], 0)]));
        const checks = hits.reduce((n, { trial, cue }) => n + trial.tools.filter(a =>
          a.at > cue.at && a.tool === 'check' && Number.isSafeInteger(a.passes)).length, 0);
        rows.push({
          agent, repeat, timing, attempts, calls, activations: hits.length,
          passed: hits.filter(h => h.trial.pass).length,
          executable: hits.filter(h => h.trial.executable).length,
          uncredited: hits.filter(h => !h.cue.received).length,
          laterCalls: later.length, laterUsage, checks,
          discounted: price(laterUsage, code.rates, variableCost),
          full: price(laterUsage, cold.rates, full.optimized.variableCost),
        });
      }
    }
  }
  return rows;
}

export async function published() {
  return opportunity(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const percent = n => n === null ? 'undefined' : (100 * n).toFixed(1) + '%';
  console.log('Automatic repairs only. Hypothetical cues, no measured savings or changes to agent behavior.');
  console.log('Early requires a failed save check with no increase in passes since the previous failed check.');
  console.log('Delayed requires failed checks on two consecutive saves.');
  console.log('Passes and working code count affected sessions. Uncredited means the triggering report lacks a verified receipt.');
  console.log('Calls, checks and estimated cost shares after the edit proposal count regardless of receipt.');
  console.log('Denominators include every automatic repair in the row. The two timings overlap and cannot be added.');
  console.table((await published()).map(({ agent, repeat, timing, activations, attempts, passed, executable,
    uncredited, laterCalls, calls, checks, discounted, full }) => ({
    agent, repeat, timing, affected: activations + '/' + attempts, passed, working: executable,
    uncredited, laterCalls: laterCalls + '/' + calls, checks, discounted: percent(discounted.share), full: percent(full.share),
  })));
}
