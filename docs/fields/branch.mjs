import { decideLabel as evaluate, parseDecision as simple } from './decision.mjs';

// Normalize only complete, local comparison clauses. The prepared form
// belongs to the local reader, never the agent's request or a shell.
const pathToken = /(?:^| )((?:[a-z0-9][\w-]*\/){0,3}[a-z0-9][\w-]*\.json)(?=[,.?:; ]|$)/g;
const fileAction = /^(?:read|see|consult|check|use|open|look (?:at|in)|from|in|using|according to|based on|given|for|take a look at)(?: the file)?$/i;
const answer = /^(?:please )?(?:(?:only|just) )?(?:reply|respond|answer|tell me|return|give me|send back|say|output|print|use|report|write back|choose)(?: (?:with|back))? (?:(?:only|just|exactly) )?(?:with )?(?:the (?:label|word) )?/i;
const label = /^[A-Z][A-Z0-9_-]{1,23}$/;
const bare = /^(?:(?:please )?(?:return|respond|reply|give me|output|print|answer|say)(?: with)? )?(?:(?:just |only |exactly )?(?:the |one |a single )?(?:label|word|tag|answer)(?: only| alone)?|nothing else|no (?:other |extra )?(?:text|words|explanation|commentary|punctuation))$/i;
const exactCase = /^(?:(?:case|capitalization|spelling) must match(?: exactly)?|(?:use )?a? ?case[- ]sensitive (?:comparison|match)|(?:the )?(?:match|comparison) is case[- ]sensitive|(?:match|compare) (?:the )?case exactly|case[- ]sensitive)$/i;

function separateFile(text) {
  const files = [...text.matchAll(pathToken)];
  if (files.length !== 1) return null;
  const [entry] = files;
  const path = entry[1];
  const before = text.slice(0, entry.index);
  const after = text.slice(entry.index + entry[0].length);
  if (fileAction.test(before) && /^[,:.;]? /.test(after)) {
    const rest = after.replace(/^[,:.;]? (?:and |then )?/i, '');
    return { path, rest };
  }
  const last = /[.] (?:read|check|use|open|use the value in|you['’]ll find it in)(?: the file)?$/i;
  if (!after && last.test(before)) return { path, rest: before.replace(last, '') };
  const inFile = / (?:in|of|from)(?: the file)?$/i;
  if (!inFile.test(before)) return null;
  return { path, rest: before.replace(inFile, '') + after };
}

function predicate(text) {
  const m = /^(?:the )?(?:top-level )?(?:(?:value of|field|key|property) )?([a-z][\w-]{0,63})(?: field| flag| setting| key| value| property| count)? (.+)$/i.exec(text);
  if (!m) return null;
  const [, key, raw] = m;
  let value = raw.replace(/^is set to /i, 'is ');
  if (/^(?:is |equals |matches |is exactly )?"[a-z0-9_.-]+"(?: exactly| with the same capitalization| case-sensitively| \(case-sensitive\))?$/i.test(value)) {
    value = value.replace(/^matches /i, 'is ').replace(/( exactly| with the same capitalization| case-sensitively| \(case-sensitive\))$/i, '');
  }
  value = value.replace(/^(?:is )?(-?\d+) or (?:less|lower|fewer)$/i, '<= $1')
    .replace(/^(?:is )?(-?\d+) or (?:more|higher|greater)$/i, '>= $1');
  return key + ' ' + value;
}

function choices(text) {
  let left, right;
  const prefix = text.split(/[,;.]? (?:otherwise|else),? /i);
  if (prefix.length === 2) [left, right] = prefix;
  else {
    const suffix = /^(.*)(?:[,;]? (?:and|or) |[,;] )([^,;.]+) otherwise$/i.exec(text);
    if (!suffix) return null;
    [, left, right] = suffix;
  }
  const no = right.replace(answer, '');
  if (!label.test(no)) return null;
  let yes, condition;
  if (/^(?:if|when) /i.test(left)) {
    const action = /^(?:if|when) (.+?)(?:,? (?:then )?)((?:please )?(?:only |just )?(?:reply|respond|answer|tell me|return|give me|send back|say|output|print|use|report|write back|choose) .+)$/i.exec(left);
    if (!action) return null;
    condition = action[1];
    yes = action[2].replace(answer, '');
  } else {
    if (!answer.test(left)) return null;
    const bits = left.replace(answer, '').split(/ (?:if|when) /i);
    if (bits.length !== 2) return null;
    [yes, condition] = bits;
  }
  if (!label.test(yes) || yes === no) return null;
  return { yes, no, condition };
}

export function localDecision(request) {
  if (simple(request) && !/\x60(?:true|false|-?[0-9]+)\x60/.test(request)) return request;
  if (typeof request !== 'string' || request.length > 512) return null;
  let q = request.replace(/\r?\n$/, '').replaceAll('’', "'");
  if (/[^\x20-\x7e]/.test(q)) return null;
  q = q.trim().replace(/ +/g, ' ').replace(/\.$/, '')
    .replace(/^(?:please |(?:can|could|would) you (?:please )?)/i, '')
    .replace(/(?<![^\s])\x60("[\w.-]+"|[\w./-]+)\x60(?=[ ,;:.?]|$)/g, '$1');
  if (q.includes('\x60')) return null;
  const segments = q.split('. ');
  if (segments.length > 1 && exactCase.test(segments.at(-1))) segments.pop();
  if (segments.length > 1 && bare.test(segments.at(-1))) segments.pop();
  const named = separateFile(segments.join('. '));
  if (!named) return null;
  let rest = named.rest.replace(/^(?:please |and )/i, '').replace(/,? (?:and )?nothing else$/i, '');
  const key = /^(?:look at|check|read|use|see|inspect) (?:the )?(?:top-level )?([a-z][\w-]{0,63})(?: field| key| count| flag| setting| value)?[.:,] (.+)$/i.exec(rest);
  if (key) rest = key[2];
  const question = /^(?:(?:check |see )?whether (.+)|is (.+))\? (.+)$/i.exec(rest);
  const branches = choices(question ? question[3] : rest);
  if (!branches) return null;
  let { condition, yes, no } = branches;
  if (question) {
    if (key || !/^(?:so|it is|yes)$/i.test(condition)) return null;
    condition = question[1] ?? question[2];
  }
  if (key) {
    if (!/^it(?:'s| is| equals| exceeds| matches) /i.test(condition)) return null;
    condition = key[1] + ' ' + condition.replace(/^it(?:'s | )/i, m => m.includes("'") ? 'is ' : '');
  }
  const clause = predicate(condition);
  if (!clause) return null;
  const query = 'From ' + named.path + ', return ' + yes + ' if ' + clause + ', otherwise ' + no + '.';
  const parsed = simple(query);
  return parsed?.path === named.path && parsed.yes === yes && parsed.no === no ? query : null;
}

export function parseDecision(request) {
  return simple(localDecision(request));
}

export function decideLabel(request, text) {
  return evaluate(localDecision(request), text);
}
