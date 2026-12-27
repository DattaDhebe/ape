import { rates as defaults } from '../profiles/tracker.mjs';

const keys = ['input', 'output', 'cacheRead', 'cacheWrite'];
const amount = n => Number.isFinite(n) && n >= 0 && n <= 1e6;
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n < 8640000000000000;

export function prices(source = defaults) {
  if (!source || !keys.every(k => amount(source[k]))) throw Error('Invalid prices.');
  return Object.fromEntries(keys.map(k => [k, source[k]]));
}

// Only copy numeric meters. In particular, never spread a provider result into a file.
export function counters(usage) {
  if (!usage || !keys.every(k => Number.isSafeInteger(usage[k]) && usage[k] >= 0) ||
      !amount(usage.extraCost)) return null;
  const { input, output, cacheRead, cacheWrite, extraCost } = usage;
  if (!Number.isSafeInteger(input + output + cacheRead + cacheWrite)) return null;
  return { input, output, cacheRead, cacheWrite, extraCost };
}

export function normalize(event) {
  if (!event || typeof event.session !== 'string' || !event.session || !validTime(event.at)) {
    throw Error('Invalid event header.');
  }
  const { at, session, kind } = event;
  if (kind === 'usage' || kind === 'reuse') {
    const usage = counters(event.usage);
    return usage ? { at, session, kind, usage } :
      { at, session, kind: kind === 'usage' ? 'unknown' : 'local' };
  }
  if (kind === 'local' || kind === 'unknown') return { at, session, kind };
  throw Error('Unrecognized event.');
}

function day(ms) {
  if (ms == null) return null;
  const date = new Date(ms);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(x => String(x).padStart(2, '0')).join('-');
}

function period(start, now) {
  return { from: day(start), to: day(now), events: 0, calls: 0, tokens: 0,
    spend: 0, unknown: 0, cacheSavings: 0, skipped: 0, compared: 0,
    tokenSavings: null, apeSavings: null };
}

function add(row, { kind, usage }, rates) {
  row.events++;
  if (kind === 'unknown') { row.unknown++; return; }
  if (kind === 'local') { row.skipped++; return; }
  const { input, output, cacheRead, cacheWrite, extraCost } = usage;
  const cost = keys.reduce((sum, k) => sum + usage[k] * rates[k], 0) / 1e6;
  const tokens = input + output + cacheRead + cacheWrite;
  if (kind === 'reuse') {
    row.skipped++;
    row.compared++;
    // Exact approved reply reused. Estimate tokens and token cost from its
    // original call. Never assume that an extra fee would have recurred.
    row.tokenSavings = (row.tokenSavings ?? 0) + tokens;
    row.apeSavings = (row.apeSavings ?? 0) + cost;
  } else {
    row.calls++;
    row.tokens += tokens;
    row.spend += cost + extraCost;
    row.cacheSavings += (cacheRead * (rates.input - rates.cacheRead) +
      cacheWrite * (rates.input - rates.cacheWrite)) / 1e6;
  }
  if (!Number.isSafeInteger(row.tokens) ||
      (row.compared && !Number.isSafeInteger(row.tokenSavings))) throw Error('Too many tokens.');
}

export function summarize(events, { now = Date.now(), session, enabled = true, rates = defaults } = {}) {
  if (!validTime(now)) throw Error('Invalid date.');
  rates = prices(rates);
  const today = new Date(now);
  const year = today.getFullYear(), month = today.getMonth();
  // Local calendar boundaries handle short and long days at DST changes.
  const monday = new Date(year, month, today.getDate() - (today.getDay() + 6) % 7).getTime();
  const first = new Date(year, month, 1).getTime();
  const visible = events.map(normalize).filter(e => e.at <= now);
  const latest = visible.reduce((last, e) => !last || last.at <= e.at ? e : last, null);
  const id = session ?? latest?.session;
  let start;
  const periods = { session: period(null, now), week: period(monday, now), month: period(first, now) };
  for (const e of visible) {
    if (id === e.session) {
      start = Math.min(start ?? e.at, e.at);
      add(periods.session, e, rates);
    }
    if (e.at >= monday) add(periods.week, e, rates);
    if (e.at >= first) add(periods.month, e, rates);
  }
  periods.session.from = day(start);
  for (const row of Object.values(periods)) {
    for (const key of ['spend', 'cacheSavings', 'apeSavings']) {
      if (row[key] !== null) row[key] = Number(row[key].toFixed(12));
    }
  }
  return { version: 1, updated: today.toISOString(), enabled, periods, rates };
}
