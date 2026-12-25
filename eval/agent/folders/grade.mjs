// These local synthetic projects use the same isolated child and fresh vm
// contexts as ../code-grade.mjs. Named, multi-argument functions need per-case
// outcomes and an identity check for the returned parcels. The worker never
// receives expected values. Do not use this as a sandbox for hostile code.
import { execFile } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

const names = {
  mock: 'increment',
  'code-01': 'amountDue', 'code-02': 'shippingCents', 'code-03': 'unreadCount',
  'code-04': 'seatsLeft', 'code-05': 'groupLoads', 'code-06': 'hasConflict',
};

function worker() {
  const vm = require('node:vm');
  const { name, source, inputs } = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const declaration = new vm.Script('"use strict"; delete globalThis.console; delete globalThis.Atomics;\n' +
    source + '\n;' + name);
  const budget = { timeout: 150 };
  function evaluate(run, args, parcels) {
    const originals = parcels && args[0].slice();
    const result = run(...args);
    if (parcels) {
      const flat = result.flat();
      if (flat.length !== originals.length || flat.some((item, i) => item !== originals[i])) throw new Error();
    }
    return JSON.stringify([result, args], function (key, value) {
      if (this[key] === value && (value === null || typeof value === 'string' || typeof value === 'boolean' ||
          Number.isFinite(value) || Array.isArray(value) || (typeof value === 'object' &&
          [Object.prototype, null].includes(Object.getPrototypeOf(value))))) return value;
      throw new Error();
    });
  }
  for (const input of inputs) {
    const context = vm.createContext(Object.create(null), {
      codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate',
    });
    const fn = declaration.runInContext(context, budget);
    if (typeof fn !== 'function' || Function.prototype.toString.call(fn) !== source ||
        fn.length !== input.length) throw new Error();
    const literal = JSON.stringify(JSON.stringify(input));
    let output;
    try {
      output = vm.runInContext('(' + evaluate + ')(' + name + ',JSON.parse(' + literal + '),' +
        (name === 'groupLoads') + ')', context, budget);
    } catch { output = 'null'; }
    if (typeof output !== 'string' || output.length > 65536) throw new Error();
    process.stdout.write(output + '\n');
  }
}

const flags = [
  process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission',
  '--no-addons', '--jitless', '--disable-proto=throw', '--disallow-code-generation-from-strings',
  '--no-warnings', '--max-old-space-size=32', '--input-type=commonjs', '-e',
  'try { (' + worker + ')() } catch { process.exitCode = 1 }',
];

async function execute(id, source, cases) {
  const none = cases.map(() => false);
  if (!cases.length || !Object.hasOwn(names, id) || typeof source !== 'string' || Buffer.byteLength(source) > 16384) return none;
  const name = names[id];
  source = source.trim().replace(/;$/, '').trimEnd();
  if (!new RegExp('^function\\s+' + name + '\\s*\\(').test(source) || !source.endsWith('}')) return none;
  const body = JSON.stringify({ name, source, inputs: cases.map(t => t.args) });
  return new Promise(resolve => {
    const child = execFile(process.execPath, flags, {
      env: {}, windowsHide: true, timeout: 4000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024,
    }, (error, stdout) => {
      if (error) return resolve(none);
      try {
        const outputs = stdout.trimEnd().split('\n').map(line => JSON.parse(line));
        resolve(outputs.length === cases.length ? cases.map(({ expected, args }, i) =>
          isDeepStrictEqual(outputs[i], [expected, args])) : none);
      } catch { resolve(none); }
    });
    child.stdin.on('error', () => resolve(none));
    child.stdin.end(body);
  });
}

const int = Number.isSafeInteger;
const label = x => int(x) || typeof x === 'string' && !!x;
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x, check) => Array.isArray(x) && x.every(v => object(v) && check(v));
const rental = x => object(x) && label(x.id) && label(x.roomId) && typeof x.cancelled === 'boolean' &&
  int(x.startMs) && int(x.endMs) && x.startMs < x.endMs;

function fits(id, args) {
  if (!Array.isArray(args)) return false;
  const [a, b, c] = args;
  switch (id) {
    case 'mock': return args.length === 1 && typeof a === 'number';
    case 'code-01': return args.length === 2 && int(b) && list(a, v => int(v.unitCents) && int(v.quantity));
    case 'code-02': return args.length === 2 && int(b) && list(a, v => int(v.totalCents) && typeof v.physical === 'boolean');
    case 'code-03': return args.length === 1 && list(a, v => label(v.threadId) && int(v.sentAt) &&
      typeof v.direction === 'string' && !!v.direction && (typeof v.read === 'boolean' ||
        v.direction !== 'inbound' && !Object.hasOwn(v, 'read')));
    case 'code-04': return args.length === 3 && int(a) && int(c) && list(b, v =>
      typeof v.status === 'string' && !!v.status && int(v.seats) && v.seats > 0 &&
      (v.status !== 'held' || int(v.expiresAtMs)));
    case 'code-05': return args.length === 2 && int(b) && b > 0 &&
      list(a, v => int(v.weightGrams) && v.weightGrams >= 0);
    case 'code-06': return args.length === 2 && rental(a) && list(b, rental);
    default: return false;
  }
}

function parseTests(id, text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 32768) return null;
  try {
    const tests = JSON.parse(text);
    if (!Array.isArray(tests) || tests.length > 32 ||
        !tests.every(t => object(t) && Object.keys(t).length === 2 && Object.hasOwn(t, 'expected') &&
          fits(id, t.args)) || !isDeepStrictEqual(tests, JSON.parse(JSON.stringify(tests)))) return null;
    return tests;
  } catch { return null; }
}

// Find a proof that another order would save a load. An oversized parcel must
// travel alone in every order. After removing those, the best packing of each
// subset minimizes (load count, weight of the last load) lexicographically.
function reorderSaves(items, max, count) {
  const weights = items.map(p => p.weightGrams).filter(w => w <= max);
  count -= items.length - weights.length;
  if (count <= 1 || weights.reduce((n, w) => n + w, 0) > max * (count - 1)) return false;
  if (weights.length > 16) {
    // On larger inputs award credit only for a constructive witness.
    const bins = [];
    for (const weight of weights.sort((a, b) => b - a)) {
      const i = bins.findIndex(w => w + weight <= max);
      if (i < 0) bins.push(weight);
      else bins[i] += weight;
    }
    return bins.length < count;
  }
  const size = 1 << weights.length;
  const loads = new Uint8Array(size).fill(255);
  const used = new Float64Array(size);
  loads[0] = 1;
  for (let set = 1; set < size; set++) {
    for (let bits = set; bits; bits &= bits - 1) {
      const bit = bits & -bits;
      const prev = set ^ bit;
      const w = weights[31 - Math.clz32(bit)];
      const overflow = used[prev] + w > max;
      const n = loads[prev] + Number(overflow);
      const last = overflow ? w : used[prev] + w;
      if (n < loads[set] || n === loads[set] && last < used[set]) {
        loads[set] = n;
        used[set] = last;
      }
    }
  }
  return loads[size - 1] < count;
}

// The case must pass against the reference before any scenario earns credit.
// A single case can exercise multiple independently observable requirements.
function scenarios(id, { args: [a, b, c], expected }) {
  switch (id) {
    case 'code-01': {
      const subtotal = a.reduce((n, line) => n + line.unitCents * line.quantity, 0);
      return [a.length === 2 && a[0].quantity !== a[1].quantity, a.length === 0,
        subtotal > 0 && b === subtotal, a.length > 0 && b > subtotal];
    }
    case 'code-02': {
      const shipped = a.filter(x => x.physical);
      const subtotal = shipped.reduce((n, line) => n + line.totalCents, 0);
      return [shipped.length > 0 && subtotal - b === 5000, subtotal >= 5000 && subtotal - b === 4999,
        shipped.length > 0 && shipped.length < a.length, a.length > 0 && !shipped.length];
    }
    case 'code-03': {
      const pair = condition => a.some((x, i) => a.some((y, j) =>
        i < j && x.threadId === y.threadId && condition(x, y)));
      return [pair((x, y) => x.sentAt > y.sentAt),
        pair((x, y) => x.direction === 'inbound' && y.direction !== 'inbound' && y.sentAt > x.sentAt ||
          y.direction === 'inbound' && x.direction !== 'inbound' && x.sentAt > y.sentAt),
        pair((x, y) => x.sentAt === y.sentAt), !a.length];
    }
    case 'code-04': {
      const live = booking => booking.status === 'held' && booking.expiresAtMs > c;
      const seats = b.reduce((n, booking) =>
        n + (booking.status === 'confirmed' || live(booking) ? booking.seats : 0), 0);
      return [b.some(v => v.status === 'held' && v.expiresAtMs === c),
        b.some(live) && b.some(v => ['cancelled', 'canceled'].includes(v.status)),
        b.some(v => v.status === 'confirmed' && v.expiresAtMs == null), seats > a];
    }
    case 'code-05': {
      return [expected.some(load => load.length > 1 && load.reduce((n, p) => n + p.weightGrams, 0) === b),
        a.some((p, i) => p.weightGrams > b && a[i - 1]?.weightGrams < b && a[i + 1]?.weightGrams < b),
        reorderSaves(a, b, expected.length), !a.length];
    }
    case 'code-06': {
      const overlap = v => v.startMs < a.endMs && a.startMs < v.endMs;
      const active = v => v.roomId === a.roomId && !v.cancelled && v.id !== a.id;
      return [!expected && b.some(v => active(v) && (v.startMs === a.endMs || a.startMs === v.endMs)),
        b.some(v => active(v) && (v.startMs < a.startMs && a.endMs < v.endMs ||
          a.startMs < v.startMs && v.endMs < a.endMs)),
        !expected && b.some(v => overlap(v) && !v.cancelled && v.id !== a.id && v.roomId !== a.roomId),
        !expected && b.some(v => overlap(v) && v.cancelled && v.id !== a.id && v.roomId === a.roomId),
        !expected && b.some(v => overlap(v) && !v.cancelled && v.id === a.id && v.roomId === a.roomId)];
    }
    default: throw new Error('Unknown repair.');
  }
}

export async function gradeRepair(item, source, testsText) {
  const tests = parseTests(item.id, testsText) ?? [];
  const [official, correct] = await Promise.all([
    execute(item.id, source, [...item.publicTests, ...item.hiddenTests]),
    execute(item.id, item.reference, tests),
  ]);
  const covered = new Set();
  tests.forEach((test, i) => {
    if (correct[i]) scenarios(item.id, test).forEach((ok, j) => { if (ok) covered.add(j); });
  });
  return {
    working: official.length > 0 && official.every(Boolean),
    validTests: tests.length > 0 && correct.every(Boolean),
    coverage: covered.size,
    required: item.id === 'code-06' ? 5 : 4,
  };
}

// Used by the project host. Invalid tests.json contributes one failed parse
// check. No reference, hidden inputs or grading feedback reach the agent.
export async function runSuite(item, source, testsText) {
  const tests = parseTests(item.id, testsText);
  const outcomes = await execute(item.id, source, [...item.publicTests, ...(tests ?? [])]);
  const passed = outcomes.filter(Boolean).length;
  const total = outcomes.length + Number(!tests);
  return { passed, failed: total - passed, total };
}
