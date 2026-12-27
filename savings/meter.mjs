import { createHash, randomUUID } from 'node:crypto';
import { counters, normalize, summarize } from './periods.mjs';
import { history } from './history.mjs';

const dollars = n => '$' + Math.abs(n).toFixed(8);
const count = n => n.toLocaleString('en-US');

export function display({ periods, rates, enabled }, { latest = false, compact = false } = {}) {
  const row = (title, r) => {
    const savings = r.compared ? dollars(r.apeSavings) + ' / ' + count(r.tokenSavings) +
      ' tokens saved on ' + count(r.compared) + (r.compared === 1 ? ' matched skip' : ' matched skips') :
      'savings unknown (no matched skip)';
    const cache = r.cacheSavings < 0 ? 'cache premium ' : 'cache discount ';
    const q = r.quality;
    const rated = q && q.tasks - q.pending;
    const quality = !q ? '' : '\n  Your ratings · ' +
      (rated ? 'first try ' + q.first + '/' + rated + ' · eventual ' + q.passed + '/' + rated : 'none yet') +
      (q.pending ? ' · ' + q.pending + ' pending' : '') +
      (q.replays ? ' · ' + q.rejected + ' rejected replays' : '') +
      ' · per success ' + (q.costPerSuccess === null ? 'unavailable' : dollars(q.costPerSuccess));
    return title + ' · APE ' + savings + ' · ' + count(r.skipped) + ' local' +
      ' · ' + count(r.tokens) + ' tokens used · ' + dollars(r.spend) + ' spent · ' +
      cache + dollars(r.cacheSavings) +
      (r.unknown ? ' · partial, ' + r.unknown + ' usage gaps' : '') + quality;
  };
  const lines = [
    'APE savings · estimated USD · cache pricing shown separately',
    row(latest ? 'Latest session' : 'This session', periods.session),
  ];
  if (!compact) lines.push(row('This week', periods.week), row('This month', periods.month));
  if (!enabled) lines.push('History off. Run ape savings enable here for weekly and monthly totals.');
  if (latest) lines.push('USD per million tokens · fresh ' + rates.input + ' · output ' + rates.output +
    ' · cache read ' + rates.cacheRead + ' · cache write ' + rates.cacheWrite);
  return lines.join('\n');
}

// One ID per CLI invocation. The dashboard follows the latest active session,
// while each process shows its own session even with other terminals active.
export function meter({ storage, log = message => console.error(message), session = randomUUID(),
  now = Date.now, ephemeral = true } = {}) {
  const current = [];
  let offline = false, rates;
  function record(kind, usage, { task, attempt } = {}) {
    const at = now();
    const event = normalize({ at, session, kind, usage, task, attempt });
    if (!offline) {
      try {
        storage ??= history();
        const state = storage.config();
        rates = state.rates;
        if (!state.enabled && !ephemeral) return;
        current.push(event);
        if (state.enabled && storage.append(event)) {
          const summary = storage.report(session, at);
          log(display(summary));
          return summary;
        }
      } catch {
        // Do not retry a possibly partial write or resume a silent gap.
        if (current.at(-1) !== event) current.push(event);
        offline = true;
        log('Local savings history unavailable. Recorded totals may be incomplete. Session only until restart.');
      }
    } else current.push(event);
    if (ephemeral || offline) {
      const summary = summarize(current, { now: at, enabled: false, session, rates });
      log(display(summary, { compact: true }));
      return summary;
    }
  }
  return { record };
}

// Observe the same terminal commands as trackedSession and ratedReplies.
// A command is a rating only while an answer is pending. Never inspect the
// request to infer a pass, or pass terminal text to storage.
export function ratedMeter(live, { reuse = false } = {}) {
  let task = 0, attempt = 0, pending = false;
  return {
    record(kind, usage) {
      if (!attempt) task++;
      pending = true;
      return live.record(kind, usage, { task, attempt: ++attempt });
    },
    async *lines(input) {
      for await (const line of input) {
        if (pending) {
          const cmd = line.trim();
          const pass = cmd === '/pass' || reuse && cmd === '/keep';
          if (pass || cmd === '/fail' || cmd === '/retry') {
            live.record(pass ? 'pass' : cmd === '/fail' ? 'fail' : 'retry', null, { task, attempt });
            pending = false;
            if (cmd !== '/retry') attempt = 0;
          }
        }
        yield line;
      }
    },
  };
}

// The store authorizes reuse. Its exact context key is available only in
// memory during the callback. Keep the same 16-entry FIFO limit as the store.
export function reuseMeter(live) {
  const references = new Map();
  let key;
  return {
    observe(_packet, identity) { key = identity; },
    clear() { references.clear(); key = undefined; },
    async ask(store, request, options) {
      key = undefined;
      let result;
      try { result = await store.ask(request, options); }
      catch (error) { live.record('unknown'); throw error; }
      const id = createHash('sha256').update(request).digest('hex');
      const identity = key;
      key = undefined;
      const prior = references.get(id);
      if (result.reused) live.record('reuse', identity && prior?.identity === identity ? prior.receipt : null);
      else live.record('usage', result.usage);
      const receipt = counters(result.usage);
      if (!result.reused) references.delete(id);
      return {
        ...result,
        keep() {
          if (!result.keep()) return false;
          if (identity && receipt) {
            if (!references.has(id) && references.size >= 16) references.delete(references.keys().next().value);
            references.set(id, { identity, receipt });
          }
          return true;
        },
        forget() { references.delete(id); return result.forget(); },
      };
    },
  };
}
