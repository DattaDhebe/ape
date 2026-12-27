import { isUtf8 } from 'node:buffer';
import { pipeline } from 'node:stream/promises';

const maxLine = 1024 * 1024;
const count = n => Number.isSafeInteger(n) && n >= 0;

// Other clients can report one disjoint set of counters per line. Do not
// carry arbitrary event fields (including client IDs or text) into history.
function disjoint(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  const { input, output, cacheRead, cacheWrite, extraCost = 0 } = event;
  if (![input, output, cacheRead, cacheWrite].every(count) ||
      !count(input + output + cacheRead + cacheWrite) ||
      !Number.isFinite(extraCost) || extraCost < 0) return null;
  return { input, output, cacheRead, cacheWrite, extraCost };
}

function parseLine(bytes) {
  if (!bytes || !isUtf8(bytes)) return null;
  const text = bytes.toString('utf8').trim();
  if (!text) return undefined;
  try { return JSON.parse(text); } catch { return null; }
}

// Only the client's terminal counters are additive. A Claude result already
// covers its assistant messages, and Codex includes reasoning in output.
function charge(codex, usage) {
  if (!usage || typeof usage !== 'object' || Array.isArray(usage)) return null;
  const { input_tokens: raw, output_tokens: output, total_tokens: total } = usage;
  const cacheRead = codex ? usage.cached_input_tokens : usage.cache_read_input_tokens;
  const { cache_creation_input_tokens: created, cache_write_input_tokens: written } = usage;
  const cacheWrite = created ?? written ?? 0;
  if (![raw, output, cacheRead, cacheWrite].every(count) ||
      (created !== undefined && created !== cacheWrite) || (written !== undefined && written !== cacheWrite)) return null;
  const input = codex ? raw - cacheRead : raw;
  const tokens = input + cacheRead + cacheWrite + output;
  if (input < 0 || !count(tokens) || tokens === output ||
      (total !== undefined && total !== (codex ? raw + output : tokens))) return null;
  return { input, output, cacheRead, cacheWrite, extraCost: 0 };
}

// Observe one event at a time without keeping IDs, messages or any history.
// A repeated terminal with no new turn is ambiguous. Flag the gap once,
// retaining already measured usage without counting the same charge twice.
function observer(agent, record) {
  const codex = agent === 'codex';
  let finished = false, started = false, damaged = false;
  async function gap() {
    if (!damaged) await record(null);
    damaged = true;
  }
  return {
    async line(bytes) {
      const event = parseLine(bytes);
      if (event === undefined) return;
      if (agent === 'usage') {
        finished = true;
        return record(disjoint(event));
      }
      if (typeof event?.type !== 'string' || !event.type) return gap();
      const { type } = event;
      const start = codex ? type === 'turn.started' : type === 'system' && event.subtype === 'init';
      if (start || finished && (codex ? type === 'thread.started' : type === 'user')) {
        if (started) await gap();
        started = start;
        finished = damaged = false;
        return;
      }
      if (codex ? type !== 'turn.completed' && type !== 'turn.failed' : type !== 'result') return;
      if (finished) return gap();
      finished = true;
      started = false;
      const usage = type === 'turn.failed' ? null : charge(codex, event.usage);
      if (usage) await record(usage);
      else await gap();
    },
    async end(interrupted) {
      if (interrupted || !finished) await gap();
    },
  };
}

// A transparent NDJSON tee. Forward raw chunks even when a line is too
// large or malformed. Only the bounded copy is interpreted as UTF-8.
export async function readNative(agent, input, output, record) {
  if (!['codex', 'claude', 'usage'].includes(agent)) throw new Error('Expected codex, claude or usage.');
  // A broken meter must not truncate the agent's answer or retry a write.
  let failed = false, failure;
  const events = observer(agent, async usage => {
    if (failed) return;
    try { await record(usage); } catch (error) { failed = true; failure = error; }
  });
  const line = Buffer.allocUnsafe(maxLine);
  let size = 0;
  async function* observe(stream) {
    for await (const chunk of stream) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      yield bytes;
      let start = 0;
      while (start < bytes.length) {
        const newline = bytes.indexOf(10, start);
        const end = newline === -1 ? bytes.length : newline;
        if (size + end - start <= maxLine) bytes.copy(line, size, start, end);
        size = Math.min(maxLine + 1, size + end - start);
        if (newline === -1) break;
        await events.line(size > maxLine ? null : line.subarray(0, size));
        size = 0;
        start = end + 1;
      }
    }
    if (size) await events.line(size > maxLine ? null : line.subarray(0, size));
  }
  try {
    await pipeline(input, observe, output, { end: false });
  } catch (error) {
    if (input.errored && !output.errored) await events.end(true);
    throw error;
  }
  await events.end(false);
  if (failed) throw failure;
}
