import { estimate, rates as defaults } from '../profiles/tracker.mjs';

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
  const tag = { at, session, kind };
  if (event.task !== undefined || event.attempt !== undefined) {
    const { task, attempt } = event;
    if (![task, attempt].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('Invalid task counters.');
    Object.assign(tag, { task, attempt });
    if (kind === 'pass' || kind === 'fail' || kind === 'retry') return tag;
  }
  if (kind === 'usage' || kind === 'reuse') {
    const usage = counters(event.usage);
    return usage ? { ...tag, usage } : { ...tag, kind: kind === 'usage' ? 'unknown' : 'local' };
  }
  if (kind === 'local' || kind === 'unknown') return tag;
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

function tokenCost(usage, rates) {
  return keys.reduce((sum, k) => sum + usage[k] * rates[k], 0) / 1e6;
}

function add(row, { kind, usage }, rates) {
  row.events++;
  if (kind === 'unknown') { row.unknown++; return; }
  if (kind === 'local') { row.skipped++; return; }
  const { input, output, cacheRead, cacheWrite, extraCost } = usage;
  const cost = tokenCost(usage, rates);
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

// Reconcile ratings only with their own interactive session and task. Append
// order disambiguates entries recorded within the same millisecond. A clear
// or opt-in mid-task can leave an orphan rating or retry without an opener.
const rating = kind => ['pass', 'fail', 'retry'].includes(kind);
function collectTask(tasks, e, rates) {
  const key = e.session + '/' + e.task;
  if (e.attempt === 1 && !rating(e.kind)) {
    if (tasks.has(key)) throw Error('Duplicate task.');
    tasks.set(key, { at: e.at, session: e.session, attempts: 0, spend: 0, fullInputSpend: 0, freshInput: 0, unknown: 0,
      replays: 0, rejected: 0, next: true });
  }
  const task = tasks.get(key);
  if (!task || task.broken) return;
  if (rating(e.kind)) {
    if (task.attempts !== e.attempt || task.next || task.done) return;
    if (task.replays && e.attempt === 1 && e.kind !== 'pass') task.rejected++;
    task.next = e.kind === 'retry';
    if (!task.next) task.done = e.kind;
    return;
  }
  if (!task.next || task.attempts + 1 !== e.attempt) {
    // A missing intermediate event makes this sequence incomplete.
    task.attempts++;
    task.unknown++;
    task.broken = true;
    return;
  }
  task.attempts++;
  task.next = false;
  if (e.kind === 'usage') {
    // Retain known charges, but respect the interactive launcher's check
    // for incomplete input or output receipts before pricing a success.
    task.spend += tokenCost(e.usage, rates) + e.usage.extraCost;
    // Reprice only the actual calls for this task. Period usage can also
    // contain unrated native turns or the tail of an earlier week's retry.
    const { input, cacheRead, cacheWrite, output, extraCost } = e.usage;
    // Only a real call can supply fresh tokens for further cache reuse.
    // This includes failed attempts, never the reference cost of a replay.
    task.freshInput += input;
    task.fullInputSpend += ((input + cacheRead + cacheWrite) * rates.input +
      output * rates.output) / 1e6 + extraCost;
    if (estimate(e.usage) === null) task.unknown++;
  } else if (e.kind === 'unknown') task.unknown++;
  else task.replays++;
}

function addTask(row, task) {
  const q = row.quality ??= { tasks: 0, attempts: 0, first: 0, passed: 0, pending: 0,
    replays: 0, rejected: 0, unknown: 0, spend: 0, costPerSuccess: null,
    fullInputSpend: 0, fullInputPerSuccess: null, freshInput: 0 };
  q.tasks++;
  for (const k of ['attempts', 'replays', 'rejected', 'unknown', 'spend', 'fullInputSpend', 'freshInput']) q[k] += task[k];
  if (!Number.isSafeInteger(q.freshInput)) throw Error('Too many tokens.');
  if (!task.done || task.broken) q.pending++;
  else if (task.done === 'pass') {
    q.passed++;
    if (task.attempts === 1) q.first++;
  }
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
  // A terminal follows its own session. The dashboard follows the most
  // recent turn across sessions. Ratings never displace a turn.
  const latest = visible.reduce((last, e) =>
    !rating(e.kind) && (session == null || e.session === session) &&
    (!last || last.at <= e.at) ? e : last, null);
  const id = session ?? latest?.session;
  let start;
  const periods = { session: period(null, now), week: period(monday, now), month: period(first, now) };
  const tasks = new Map();
  for (const e of visible) {
    if (e.task) collectTask(tasks, e, rates);
    if (rating(e.kind)) continue;
    if (id === e.session) {
      start = Math.min(start ?? e.at, e.at);
      add(periods.session, e, rates);
    }
    if (e.at >= monday) add(periods.week, e, rates);
    if (e.at >= first) add(periods.month, e, rates);
  }
  // Usage follows the attempt date. Keep each rated task and all its costs
  // together in the period in which its first attempt was recorded.
  for (const task of tasks.values()) {
    if (task.session === id) addTask(periods.session, task);
    if (task.at >= monday) addTask(periods.week, task);
    if (task.at >= first) addTask(periods.month, task);
  }
  periods.session.from = day(start);
  const report = { version: 1, updated: today.toISOString(), enabled, periods, rates };
  const rows = Object.values(periods);
  if (latest) {
    report.latest = period(latest.at, latest.at);
    add(report.latest, latest, rates);
    rows.push(report.latest);
  }
  for (const row of rows) {
    const q = row.quality;
    if (q) {
      if (q.passed && !q.pending && !q.unknown) {
        q.costPerSuccess = Number((q.spend / q.passed).toFixed(12));
        q.fullInputPerSuccess = Number((q.fullInputSpend / q.passed).toFixed(12));
      }
      q.spend = Number(q.spend.toFixed(12));
      q.fullInputSpend = Number(q.fullInputSpend.toFixed(12));
    }
    for (const key of ['spend', 'cacheSavings', 'apeSavings']) {
      if (row[key] !== null) row[key] = Number(row[key].toFixed(12));
    }
  }
  return report;
}
