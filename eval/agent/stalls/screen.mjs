import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { stallMonitor } from '../../../profiles/work.mjs';
import { repeatedFailure } from '../../../profiles/repeated-failure.mjs';

const read = name => readText(new URL(name, import.meta.url));
const index = n => Number.isSafeInteger(n) && n >= 0;
export async function protocol() {
  const plan = JSON.parse(await read('plan.json'));
  for (const [path, hash] of Object.entries(plan.files)) {
    if (sha256(await read(path)) !== hash) throw new Error('Changed comparison file ' + path);
  }
  return plan;
}

function trace(events, stalled) {
  const previous = stallMonitor();
  const revised = repeatedFailure({ approved: true });
  let prior = 0, current = 0, latest = -1;
  for (const [i, event] of events.entries()) {
    const { command, message, turn, revision, exit, verified } = event;
    if (!index(turn) || turn < latest || !index(revision) || typeof command !== 'string' ||
        typeof message !== 'string' || !(Number.isSafeInteger(exit) || exit === null) ||
        typeof verified !== 'boolean') throw new Error('Invalid trace event.');
    latest = turn;
    const status = !verified || exit === null ? 'unknown' : exit === 0 ? 'ok' : 'failed';
    const observed = previous.observe({ turn, revision, status, message,
      key: sha256(JSON.stringify([command, message])) });
    if (observed && !prior) prior = i + 1;
    const notice = revised.observe({ turn, revision, command, message, exit, verified, sequence: i + 1 });
    if (notice && !current) current = i + 1;
  }
  revised.close();
  return { stalled, prior, current };
}

export async function screen() {
  const plan = await protocol();
  const rows = [];
  const unique = new Set();
  for (const [name, prefix, expected, stalled] of [['failures', 'stall', 24, true], ['controls', 'control', 36, false]]) {
    const data = JSON.parse(await read(name + '.json'));
    if (data.length !== expected) throw new Error('Incomplete panel.');
    for (const [i, { id, events }] of data.entries()) {
      if (id !== prefix + '-' + String(i + 1).padStart(2, '0') || !Array.isArray(events) ||
          !events.length || unique.has(JSON.stringify(events))) throw new Error('Invalid trace ' + id);
      unique.add(JSON.stringify(events));
      rows.push({ id, ...trace(events, stalled) });
    }
  }
  function score(key) {
    const detected = rows.filter(r => r.stalled && r[key]).length;
    const alarms = rows.filter(r => !r.stalled && r[key]).length;
    return { detected, missed: 24 - detected, alarms, quiet: 36 - alarms,
      passed: detected >= plan.minimum && alarms === 0 };
  }
  return { prior: score('prior'), current: score('current'), rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { prior, current, rows } = await screen();
  console.log(JSON.stringify({ prior, current, ...(process.argv.includes('--details') ? { rows } : {}) }, null, 2));
}
