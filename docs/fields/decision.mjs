import { copyFields, parseFields } from './project.mjs';

// Only a complete, two-branch request can authorize a decision. Match the
// entire sentence and preserve case. Never evaluate expressions or infer a
// policy from a label, project content, previous turn or model response.
const source = /(?:^| )(["'\x60]?)((?:[a-z0-9][\w-]*\/){0,3}[a-z0-9][\w-]*\.json)\1(?=[,:. ]|$)/g;
const start = /^(?:please )?(?:read|check|use|using|look at|look in|from|in|open|based on|according to|for)(?: the file)?$/i;
const reply = /^(?:please )?(?:reply|respond|answer|return|give me|output|print|say|report)(?: with)? (?:only |just |exactly )?(?:the label )?/i;
const suffix = /^(?:return|give me|output|print|reply(?: with)?|respond(?: with)?|answer(?: with)?) (?:just |only )(?:the |one |a single )?(?:word|label)(?: only)?$|^(?:one |single )?(?:word|label) only$|^nothing else$/i;
const label = /^(?:\x60([A-Z][A-Z0-9_-]{1,23})\x60|([A-Z][A-Z0-9_-]{1,23}))$/;
const tests = [
  [/^(?:is )?(?:at least|no less than|greater than or equal to|>=) /i, '>='],
  [/^(?:is )?(?:at most|no more than|less than or equal to|<=) /i, '<='],
  [/^(?:(?:is )?(?:greater than|more than|over|above|>)|exceeds) /i, '>'],
  [/^(?:is )?(?:less than|fewer than|under|below|<) /i, '<'],
  [/^(?:is(?: equal to)?|equals|==|=) (?:exactly )?/i, '='],
];

function token(text) {
  const m = label.exec(text);
  const value = m?.[1] ?? m?.[2];
  return value && !/^(?:IF|OR|AND|ELSE|OTHERWISE|NOT|ONLY|RETURN|REPLY|IGNORE)$/.test(value) ? value : null;
}

function predicate(text) {
  const first = /^(?:the )?(?:top-level )?(?:(?:field|key|value of|value of the field) )?(["'\x60]?)([a-z][\w-]{0,63})\1(?: field| key)? (.+)$/i.exec(text);
  if (!first) return null;
  const [, , key, expression] = first;
  if (/^(?:value|field|key|file|row|object|it|this|that|there|any|every|no|not|is|true|false|null)$/i.test(key)) return null;
  const test = tests.find(([pattern]) => pattern.test(expression));
  if (!test) return null;
  const [pattern, op] = test;
  const raw = expression.replace(pattern, '');
  if (/^(?:0|-?[1-9][0-9]{0,15})$/.test(raw) && Number.isSafeInteger(Number(raw))) {
    return { key, op, value: Number(raw) };
  }
  if (op !== '=') return null;
  if (raw === 'true' || raw === 'false') return { key, op, value: raw === 'true' };
  const quoted = /^(["'\x60])([A-Za-z0-9][\w.-]{0,63})\1$/.exec(raw);
  return quoted ? { key, op, value: quoted[2] } : null;
}

export function parseDecision(request) {
  if (typeof request !== 'string' || request.length > 512) return null;
  const line = request.replace(/\r?\n$/, '');
  if (/[^\x20-\x7e]/.test(line)) return null;
  let q = line.trim().replace(/ +/g, ' ').replace(/\.$/, '').replace(/^please /i, '');
  const paths = [...q.matchAll(source)];
  if (paths.length !== 1) return null;
  const [match] = paths;
  const path = match[2];
  const head = q.slice(0, match.index);
  const tail = q.slice(match.index + match[0].length);
  if (start.test(head) && /^[.,:]? /.test(tail)) q = tail.replace(/^[.,:]? /, '');
  else if (/ (?:in|from|of)(?: the file)?$/i.test(head)) {
    q = head.replace(/ (?:in|from|of)(?: the file)?$/i, '') + tail;
  } else return null;

  // A final output-only reminder is allowed, but no other side request.
  const clauses = q.split('. ');
  if (clauses.length === 2 && suffix.test(clauses[1])) q = clauses[0];
  q = q.replace(/,? (?:and )?nothing else$/i, '');
  const pair = q.split(/[,;.]? (?:otherwise|else),? /i);
  if (pair.length !== 2) return null;
  const no = token(pair[1].replace(reply, ''));
  if (!no) return null;
  let body, yes;
  if (/^(?:if|when) /i.test(pair[0])) {
    const branch = /^(?:if|when) (.+?)(?:,? (?:then )?)((?:please )?(?:return|output|print|reply|respond|answer|give me|say|report) .+)$/i.exec(pair[0]);
    if (!branch || !reply.test(branch[2])) return null;
    body = branch[1];
    yes = token(branch[2].replace(reply, ''));
  } else {
    if (!reply.test(pair[0])) return null;
    const branch = pair[0].replace(reply, '').split(/ (?:if|when) /i);
    if (branch.length !== 2) return null;
    yes = token(branch[0]);
    body = branch[1];
  }
  if (!yes || yes === no) return null;
  const check = predicate(body);
  if (!check) return null;
  // Reuse the existing single-key reader. Its strict JSON checks cover
  // duplicates (including escaped aliases), numbers and inherited keys.
  const lookup = 'From ' + path + ', return "' + check.key + '" as JSON.';
  const query = parseFields(lookup);
  if (!query || query.path !== path || query.where || query.keys.length !== 1 || query.keys[0] !== check.key) return null;
  return { path, ...check, yes, no, lookup };
}

export function decideLabel(request, text) {
  const query = parseDecision(request);
  if (!query) return null;
  const { key, op, value, yes, no, lookup } = query;
  const fields = copyFields(lookup, text);
  if (fields === null) return null;
  const actual = JSON.parse(fields)[key];
  if (typeof actual !== typeof value) return null;
  const met = op === '=' ? actual === value :
    op === '<=' ? actual <= value : op === '>=' ? actual >= value :
      op === '<' ? actual < value : actual > value;
  return met ? yes : no;
}
