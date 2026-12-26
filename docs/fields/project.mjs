// A complete request must name one source, the exact keys and JSON output.
// No model text, examples, instructions or file contents participate here.
const bad = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\x00-\x1f\x7f-\x9f\u2028\u2029]/u;
const key = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const reserved = /^(?:__proto__|constructor|prototype|toJSON|also|only|or|and|except|not|all|instead|without|then|each|the|their|every|other|any|either|none|new|next|previous|full|json|rest|first|last|everything|just|nothing|as|with|to|from|more|both|extra|it|same|this|that|those|following|below|above|before|after|remaining|second|related|else|unless|if|ignore|please|otherwise|summary|explanation)$/i;

function field(text) {
  const m = /^(["'\x60]?)([A-Za-z][\w-]{0,63})\1$/.exec(text);
  return m && key.test(m[2]) && !reserved.test(m[2]) ? m[2] : null;
}

function fields(text) {
  // A comma-separated list with at most one final "and".
  const pieces = text.split(/,? and /i);
  if (pieces.length > 2 || pieces[1]?.includes(',')) return null;
  const keys = pieces.flatMap(s => s.split(/, */)).map(field);
  return keys.length && keys.length <= 12 && !keys.includes(null) &&
    new Set(keys.map(k => k.toLowerCase())).size === keys.length ? keys : null;
}

function rowSelector(text) {
  const m = /^(?:the )?(?:(?:row|record|entry|item|object) (?:where |with |whose )?)?((?:["'\x60]?)[a-z][\w-]{0,63}["'\x60]?)(?: (?:is|equals|equal to|of) | *= *| *: *| )(["'\x60]?)([a-z0-9][a-z0-9_.-]{0,63})\2$/i.exec(text);
  const name = m && field(m[1]);
  if (!name || !m[2] && (reserved.test(m[3]) || /^(?:true|false|null)$/i.test(m[3]))) return null;
  return { key: name, value: m[3], quoted: !!m[2] };
}

export function parseFields(request) {
  if (typeof request !== 'string' || request.length > 768) return null;
  let q = request.replace(/\r?\n$/, '');
  if (/[^\x20-\x7e]/.test(q)) return null;
  q = q.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[.?]$/, '');
  const names = [...q.matchAll(/(?:^| )(["'\x60]?)((?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9_-]*\.json)\1(?=$|[, .?])/g)];
  if (names.length !== 1) return null;
  const [m] = names;
  const path = m[2];
  if (path.length > 110) return null;
  const start = q.slice(0, m.index);
  const tail = q.slice(m.index + m[0].length);
  if (/^(?:read|check|use|using|look in|look at|from|in|open)(?: the file)?$/i.test(start)) {
    if (!/^[,.]? /.test(tail)) return null;
    q = tail.replace(/^[,.]? (?:please )?/i, '');
  } else if (/ (?:from|in|of|using)(?: the file)?$/i.test(start)) {
    q = start.replace(/ (?:from|in|of|using)(?: the file)?$/i, '') + tail;
  } else return null;

  let where = null;
  // A row condition is a whole prefix or suffix. Never remove free text.
  const leading = /^(?:for |where )([^,]+), (.+)$/i.exec(q);
  if (leading) {
    if (!(where = rowSelector(leading[1]))) return null;
    q = leading[2];
  }

  const jsonEnd = /(?:[,.?] (?:return|give|output|respond|reply|send|answer)(?: with)? (?:only |just )?(?:a )?(?:raw |plain |flat )?json(?: object)?(?: only)?|,? (?:as|in) (?:a )?(?:raw |plain |flat )?json(?: object)?(?: only)?|[,.?] json only)$/i;
  let suffix = jsonEnd.test(q);
  if (suffix) q = q.replace(jsonEnd, '');
  const condition = /^(.*?) (?:for|where) (.+)$/i.exec(q);
  if (condition) {
    if (where || !(where = rowSelector(condition[2]))) return null;
    q = condition[1];
  }
  if (!suffix && jsonEnd.test(q)) {
    suffix = true;
    q = q.replace(jsonEnd, '');
  }
  const action = /^(?:return|send(?: me)?|give(?: me)?|fetch|provide|display|output|extract|show(?: me)?|copy|list|print|get(?: me)?|pull|respond with|reply with|what (?:are|is)|i (?:want|need))(?: only| just)? /i;
  if (!action.test(q)) return null;
  q = q.replace(action, '');
  const prefix = /^(?:an? )?(?:flat |raw |plain )?json(?: object)? (?:with|containing|including|for) (?:only |just |exactly )?/i;
  if (!suffix && !prefix.test(q)) return null;
  if (!suffix) q = q.replace(prefix, '');
  const keys = fields(q.replace(/^(?:the )?(?:(?:following )?(?:top-level )?(?:fields|keys|properties)[:,]? )?/i, ''));
  return keys ? { path, keys, where } : null;
}

// Count structural members before and after parsing so escaped duplicates
// cannot silently collapse. Restrict numeric tokens to exact safe integers.
function data(text) {
  if (typeof text !== 'string' || !text || text.length > 65536 || /[^\S \t\r\n]/u.test(text)) return;
  const value = JSON.parse(text);
  const structure = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/[.E]|[0-9]e|-0/.test(structure)) return;
  let count = 0;
  const stack = [value];
  while (stack.length) {
    const v = stack.pop();
    if (typeof v === 'string' && bad.test(v) || typeof v === 'number' && !Number.isSafeInteger(v)) return;
    if (!v || typeof v !== 'object') continue;
    const array = Array.isArray(v);
    for (const k of Object.keys(v)) {
      if (!array) {
        if (bad.test(k) || /^(?:__proto__|constructor|prototype|toJSON)$/i.test(k)) return;
        count++;
      }
      stack.push(v[k]);
    }
  }
  if (count === structure.split(':').length - 1) return value;
}

const record = row => row !== null && typeof row === 'object' && !Array.isArray(row);

export function copyFields(request, text) {
  const query = parseFields(request);
  if (!query) return null;
  try {
    let row = data(text);
    const { where, keys } = query;
    if (where) {
      if (!Array.isArray(row) || !row.length || !row.every(r => record(r) && Object.hasOwn(r, where.key))) return null;
      const matches = row.filter(r => {
        const value = r[where.key];
        return value === where.value || !where.quoted && Number.isSafeInteger(value) && String(value) === where.value;
      });
      if (matches.length !== 1) return null;
      [row] = matches;
    }
    if (!record(row)) return null;
    const answer = Object.create(null);
    for (const k of keys) {
      if (!Object.hasOwn(row, k) || typeof row[k] === 'object' && row[k] !== null) return null;
      answer[k] = row[k];
    }
    return JSON.stringify(answer);
  } catch { return null; }
}
