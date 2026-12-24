import { createHmac, randomBytes } from 'node:crypto';

export const advice = 'These command errors repeated without a visible change. Check the cause before retrying.';

// Only a trusted tool runner can attest to the command, complete diagnostic,
// exit status, order and environment. A matching substring in a file, log,
// user message or model reply is never an observation.
function diagnostic(text) {
  if (typeof text !== 'string' || !text || text.length > 16384 ||
      /[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u.test(text) ||
      /time[ -]?out|timed out|retry|try again|backoff|connect|network|unreachable|temporary|temporarily|cancel|interrupt|killed|signal|permission|denied|resource|busy|rate.limit|unavailable|pending|refused|reset by peer|out of memory|no space|quota|lock|socket|EAI_AGAIN|EPIPE|ENET|ECONN|\b(?:408|429|50[0-9])\b/i.test(text)) return false;
  // Require a recognizable diagnostic line. Include the entire unmodified
  // message in the fingerprint, even lines that don't establish eligibility.
  return text.split(/\r?\n/).some(line => {
    if (!line || line.length > 1024) return false;
    return /^(?:npm (?:ERR!|error) Missing script:|(?:SyntaxError|ModuleNotFoundError):)/i.test(line) ||
      /^(?:.{1,256}: )?(?:No module named |bad option: |command not found\b)/i.test(line) ||
      /^(?:\S{1,160}: )?error: (?:unrecognized (?:arguments?|options?)|unknown (?:flag|option|command|argument)|invalid option|manifest path .+ does not exist)\b/i.test(line) ||
      /^(?:(?:Error: )?Cannot find (?:module|package) |(?:.+: )?error TS\d{4,5}:|error\[E\d{4}\]: )/i.test(line) ||
      /^(?:make(?:\[\d+\])?: \*{3} No rule to make target |fatal: (?:not a git repository|invalid (?:object name|reference)|Needed a single revision)\b)/i.test(line) ||
      /^(?:(?:ls|cat|cp|mv|stat|head|tail): .+: No such file or directory$|(?:sh|bash|zsh): .*(?:not found|no such file or directory))/i.test(line) ||
      /^(?:ESLint couldn't find |CMake Error: The source directory .+ does not appear to contain |pattern \S+: directory prefix .+ does not contain main module\b)/i.test(line);
  });
}

const index = n => Number.isSafeInteger(n) && n >= 0;

// One observer per session. Call once per serialized tool completion.
// Only the host supplies the increasing sequence and request number.
// The window retains at most eight keyed digests and never raw output.
export function repeatedFailure({ approved = false } = {}) {
  let active = approved === true;
  const salt = randomBytes(32);
  const recent = [];
  let turn = -1, sequence = -1, revision = -1, warned = false;
  function reset() {
    recent.length = 0;
    return null;
  }
  function close() {
    active = false;
    salt.fill(0);
    reset();
  }
  function observe(event) {
    if (!active) return null;
    const { turn: request, sequence: order, revision: state, command, exit, message, verified } = event ?? {};
    if (!index(request) || !index(order) || order <= sequence || request < turn) return reset();
    if (request !== turn) {
      turn = request;
      warned = false;
      revision = -1;
      reset();
    }
    if (order !== sequence + 1) reset();
    sequence = order;
    if (warned || !index(state) || state < revision) return reset();
    if (revision !== state) reset();
    revision = state;
    if (verified !== true || !Number.isInteger(exit) || exit < 1 || exit > 127 ||
        typeof command !== 'string' || command.length > 4096 || !command.trim() ||
        /[\p{Cf}\p{Cs}\x00-\x1f\x7f-\x9f]/u.test(command) || !diagnostic(message)) return reset();
    recent.push(createHmac('sha256', salt).update(JSON.stringify([command, exit, message])).digest('hex'));
    if (recent.length > 8) recent.shift();
    for (const period of [1, 2, 3, 4]) {
      const length = period === 1 ? 3 : period * 2;
      if (recent.length < length) continue;
      const window = recent.slice(-length);
      if (!window.every((v, i) => v === window[i % period])) continue;
      warned = true;
      reset();
      return { period, text: advice };
    }
    return null;
  }
  return { observe, reset, close };
}
