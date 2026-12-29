import { createHash, randomUUID } from 'node:crypto';
import { counters, normalize, summarize } from './periods.mjs';
import { history } from './history.mjs';

const dollars = n => n && Math.abs(n) < 1e-8 ? '<$0.00000001' : '$' + Math.abs(n).toFixed(8);
const count = n => n.toLocaleString('en-US');

function ratings(q) {
  const rated = q.tasks - q.pending;
  return 'Your ratings · project rates · ' +
    (rated ? 'first try ' + q.first + '/' + rated + ' · eventual ' + q.passed + '/' + rated : 'none yet') +
    (q.pending ? ' · ' + q.pending + ' pending' : '') +
    (q.replays ? ' · ' + q.rejected + (q.rejected === 1 ? ' rejected replay' : ' rejected replays') : '') +
    ' · per success ' + (q.costPerSuccess === null ? 'unavailable' : dollars(q.costPerSuccess)) +
    (q.fullInputPerSuccess != null && q.fullInputPerSuccess !== q.costPerSuccess ?
      ' · per success at full input price ' + dollars(q.fullInputPerSuccess) : '');
}

function saved(r) {
  if (!r.compared) return 'savings unknown';
  return count(r.tokenSavings) + (r.tokenSavings === 1 ? ' token saved · ' : ' tokens saved · ') +
    dollars(r.apeSavings) + ' avoided';
}

function usage(r) {
  const cache = r.cacheSavings < 0 ? 'cache premium ' : 'cache discount ';
  return count(r.tokens) + (r.tokens === 1 ? ' token used · ' : ' tokens used · ') + dollars(r.spend) + ' spent' +
    (r.cacheSavings ? ' · ' + cache + dollars(r.cacheSavings) : '');
}

export function display({ periods, rates, enabled, latest: turn },
  { latest = false, compact = false, hint = true } = {}) {
  const rows = [[latest ? 'Latest session' : 'This session', periods.session]];
  if (!compact) rows.push(['This week', periods.week], ['This month', periods.month]);
  const lines = ['APE savings · estimated USD at project rates · only matched skips count as savings'];
  const label = title => title.padEnd(latest ? 14 : 12) + ' · ';
  if (turn && (turn.skipped || periods.session.events > 1)) {
    const detail = turn.calls ? usage(turn) : turn.unknown ? 'usage missing' : saved(turn);
    lines.push(label(latest ? 'Latest turn' : 'This turn') + detail);
  }
  for (const [title, r] of rows) {
    const parts = [saved(r)];
    if (r.compared) parts.push(count(r.compared) + (r.compared === 1 ? ' matched skip' : ' matched skips'));
    if (r.skipped > r.compared) parts.push(count(r.skipped - r.compared) + ' local without a match');
    if (!r.compared && r.calls) parts.push(usage(r));
    if (r.unknown) parts.push('partial, ' + count(r.unknown) + (r.unknown === 1 ? ' usage gap' : ' usage gaps'));
    lines.push(label(title) + parts.join(' · '));
    if (latest && r.compared && r.calls) lines.push('  ' + usage(r));
    if (latest && r.quality) lines.push('  ' + ratings(r.quality));
  }
  if (!latest && periods.session.compared && periods.session.calls) {
    lines.push(label('Session use') + usage(periods.session));
  }
  if (!enabled && hint) lines.push('History off. Run ape savings enable here for weekly and monthly totals.');
  if (latest) lines.push('USD per million tokens · fresh ' + rates.input + ' · output ' + rates.output +
    ' · cache read ' + rates.cacheRead + ' · cache write ' + rates.cacheWrite);
  return lines.join('\n');
}

// One ID per CLI invocation. The dashboard follows the latest active session,
// while each process shows its own session even with other terminals active.
export function meter({ storage, log = message => console.error(message), session = randomUUID(),
  now = Date.now, ephemeral = true } = {}) {
  const current = [];
  let offline = false, rates, hint = true;
  function show(summary, event, compact) {
    // Ratings leave the latest turn intact. Don't announce its savings twice.
    if (['pass', 'fail', 'retry'].includes(event.kind)) {
      const q = summary.periods.session.quality;
      if (q) log(ratings(q));
    } else {
      log(display(summary, { compact, hint: hint && !offline }));
      hint = summary.enabled;
    }
    return summary;
  }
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
          return show(storage.report(session, at), event, false);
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
      return show(summary, event, true);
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
