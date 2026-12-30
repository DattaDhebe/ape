// A bounded, observable state model for CI histories. A small text classifier
// chooses which kind of evidence is needed. The transition and file order
// are deterministic. A learned score alone never authorizes a rewrite.
function features(text) {
  const s = ' ' + text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const counts = new Map();
  for (const n of [2, 3, 4]) for (let i = 0; i + n <= s.length; i++) {
    const key = s.slice(i, i + n);
    counts.set(key, 1);
  }
  return counts;
}

function unit(map) {
  let norm = 0;
  for (const n of map.values()) norm += n * n;
  for (const [key, n] of map) map.set(key, n / Math.sqrt(norm));
  return map;
}

function centroid(examples) {
  const sum = new Map();
  for (const example of examples) {
    for (const [key, value] of unit(features(example))) sum.set(key, (sum.get(key) || 0) + value);
  }
  return unit(sum);
}

export function train(corpus) {
  const classes = Object.values(corpus).map(({ current, history }) => [centroid(current), centroid(history)]);
  return function intent(question) {
    if (typeof question !== 'string' || !question.trim() || question.length > 300) return 'history';
    const vector = unit(features(question));
    let latest = 0, past = 0;
    for (const pair of classes) {
      const scores = pair.map(c => {
        let sum = 0;
        for (const [key, n] of vector) sum += n * (c.get(key) || 0);
        return sum;
      });
      latest = Math.max(latest, scores[0]);
      past = Math.max(past, scores[1]);
    }
    return latest > 0.20 && latest > past ? 'current' : 'history';
  };
}

// A host can serialize this plain state and carry it to a separate invocation.
// The caller keeps the unmodified input for any fallback. No filesystem access.
export function start(question, classify) {
  if (typeof question !== 'string' || /[\r\n]/.test(question) || question.length > 300 ||
      classify(question) !== 'current') return null;
  return { question, action: 'Read the next complete test run.', runs: 0, latest: [] };
}

const result = /^(PASS|FAIL) ((?:[a-zA-Z0-9_-]+\/){2,4}[a-zA-Z0-9_-]+\.(?:test\.js|spec\.ts))$/;
function paths(lines) {
  if (!Array.isArray(lines) || lines.length < 12 || lines.length > 22) return null;
  const keys = [];
  for (const line of lines) {
    if (typeof line !== 'string' || line.length > 125) return null;
    const path = result.exec(line)?.[2];
    if (!path || keys.includes(path)) return null;
    keys.push(path);
  }
  return keys;
}

export function observe(previous, results) {
  if (!previous || !Number.isInteger(previous.runs) || previous.runs < 0 || previous.runs >= 16 ||
      typeof previous.question !== 'string' || !Array.isArray(previous.latest)) return null;
  const next = paths(results);
  if (!next) return null;
  const before = previous.runs ? paths(previous.latest) : [];
  if (!before || (!previous.runs && previous.latest.length) || previous.runs &&
      (before.length !== next.length || next.some((p, i) => p !== before[i]))) return null;
  const runs = previous.runs + 1;
  const latest = results.slice();
  const failures = latest.filter(line => line.startsWith('FAIL ')).length;
  return { question: previous.question, runs, latest, failures,
    action: 'Use the latest result per path. Check for another complete run before answering.' };
}

export function handoff(request, classify) {
  if (typeof request !== 'string' || request.length > 24000 || /\r(?!\n)/.test(request)) return null;
  const split = /^([^\r\n]+)(\r?\n)\2/.exec(request);
  if (!split) return null;
  const rows = request.slice(split[0].length).split(split[2]);
  if (rows.length < 140 || rows.length > 265) return null;
  let state = start(split[1], classify);
  if (!state) return null;
  const first = rows[0].slice(5);
  const size = rows.findIndex((row, i) => i > 0 && row.slice(5) === first);
  if (size < 12 || rows.length % size) return null;
  for (let i = 0; i < rows.length; i += size) {
    state = observe(state, rows.slice(i, i + size));
    if (!state) return null;
  }
  if (state.runs < 10 || state.failures < 1 || state.failures > 2) return null;
  return { ...state, action: 'Answer the unchanged request from the latest complete run.',
    request: split[0] + state.latest.join(split[2]) };
}
