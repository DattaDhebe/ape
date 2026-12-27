import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { appendFileSync, closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync,
  readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalize, prices, summarize } from './periods.mjs';

const limit = 16 * 1024 * 1024;
const sessionId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const stat = path => lstatSync(path, { throwIfNoEntry: false });
const unsafe = () => { throw Error('Cannot safely access the local savings history.'); };

function regular(file, write, operation) {
  const before = stat(file);
  if (!before && !write) return null;
  if (before && (!before.isFile() || before.nlink !== 1)) unsafe();
  const flags = write ? constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT : constants.O_RDONLY;
  const fd = openSync(file, flags | (constants.O_NOFOLLOW ?? 0), 0o600);
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.nlink !== 1 ||
        before && (info.ino !== before.ino || info.dev !== before.dev)) unsafe();
    if (info.size > limit) throw Error('History size limit reached. Use ape savings clear --yes to clear it.');
    return operation(fd, info.size);
  } finally { closeSync(fd); }
}

function load(file) {
  return regular(file, false, fd => readFileSync(fd, 'utf8'));
}

export function history({ cwd = process.cwd(), home = homedir() } = {}) {
  const key = createHash('sha256').update(realpathSync(cwd)).digest('hex');
  const root = realpathSync(home);
  const directory = join(root, '.ape', 'savings-v1', key);
  const settings = join(directory, 'settings.json');
  const data = join(directory, 'events.jsonl');
  function ready(create = false) {
    let path = root;
    for (const name of ['.ape', 'savings-v1', key]) {
      path = join(path, name);
      if (create && !stat(path)) {
        try { mkdirSync(path, { mode: 0o700 }); }
        catch (e) { if (e.code !== 'EEXIST') throw e; }
      }
      const entry = stat(path);
      if (!entry) return false;
      if (!entry.isDirectory() || entry.isSymbolicLink()) unsafe();
    }
    return true;
  }
  function config() {
    const raw = ready() ? load(settings) : null;
    if (raw === null) return { enabled: false, rates: prices() };
    const state = JSON.parse(raw);
    if (typeof state?.enabled !== 'boolean' || !state.rates) unsafe();
    return { enabled: state.enabled, rates: prices(state.rates) };
  }
  function configure(enabled, rates) {
    const next = { enabled, rates: prices(rates ?? config().rates) };
    ready(true);
    const temp = join(directory, randomUUID() + '.tmp');
    writeFileSync(temp, JSON.stringify(next) + '\n', { flag: 'wx', mode: 0o600 });
    renameSync(temp, settings);
    return next;
  }
  function append(event) {
    if (!config().enabled) return false;
    if (!sessionId.test(event.session)) unsafe();
    const line = JSON.stringify(normalize(event)) + '\n';
    regular(data, true, (fd, size) => {
      if (size + line.length > limit) throw Error('Local history full.');
      // One append per turn. Separate CLI processes never rewrite a shared total.
      appendFileSync(fd, line);
    });
    return true;
  }
  function report(session, now = Date.now()) {
    const state = config();
    const raw = ready() ? load(data) : null;
    const events = [];
    if (raw) for (const line of raw.trimEnd().split('\n')) {
      const event = JSON.parse(line);
      if (!sessionId.test(event.session)) unsafe();
      events.push(event);
    }
    return summarize(events, { ...state, session, now });
  }
  function clear() {
    if (!ready()) return;
    const previous = stat(data);
    if (!previous) return;
    if (!previous.isFile() || previous.nlink !== 1) unsafe();
    unlinkSync(data);
  }
  return { config, configure, append, report, clear };
}
