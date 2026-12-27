// Opt-in only. The application owns the output contract, independently of
// the task text, answer key and data. Never infer a schema from user text.
const fields = (object, names) => object && Object.getPrototypeOf(object) === Object.prototype &&
  Reflect.ownKeys(object).length === names.length && names.every(k => Object.hasOwn(object, k));
const word = token => typeof token === 'string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,63}$/u.test(token);

function compile(contract) {
  if (fields(contract, ['labels'])) {
    const { labels } = contract;
    if (!Array.isArray(labels) || labels.length < 2 || labels.length > 64 ||
        !Array.from(labels).every(word) || new Set(labels).size !== labels.length) return null;
    const allowed = [...labels];
    return { schema: { type: 'string', enum: [...allowed] }, check: text => allowed.includes(text) };
  }
  if (fields(contract, ['prefix', 'digits', 'absent'])) {
    const { prefix, digits, absent } = contract;
    if (typeof prefix !== 'string' || !/^[A-Z][A-Z0-9]{0,11}-$/.test(prefix) ||
        !Number.isSafeInteger(digits) || digits < 1 || digits > 16 || typeof absent !== 'string' ||
        !/^[A-Z][A-Z0-9_]{0,23}$/.test(absent)) return null;
    const pattern = '^(' + prefix + '[0-9]{' + digits + '}|' + absent + ')$';
    const match = new RegExp(pattern);
    return { schema: { type: 'string', pattern }, check: text => match.test(text) };
  }
  return null;
}

const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const list = (items, valid) => Array.isArray(items) && items.length > 0 && Array.from(items).every(valid);
const message = item => ['user', 'system'].includes(item?.role) && item.type === 'message' &&
  (nonempty(item.content) || list(item.content, part => part?.type === 'input_text' && nonempty(part.text)));

// Only for a trusted application that already requires a single literal
// response. No project files, tool choices or prompt messages are changed.
export function constrain(request, contract, mode) {
  if (mode !== 'literal' || !request || !Array.isArray(request.tools) || request.tools.length ||
      request.tool_choice || request.previous_response_id || request.text !== undefined ||
      request.response_format !== undefined || request.output_config !== undefined ||
      !list(request.input, message) || !request.input.some(item => item.role === 'user')) return null;
  const rule = compile(contract);
  if (!rule) return null;
  const format = { type: 'json_schema', name: 'literal', strict: true, schema: rule.schema };
  return {
    request: { ...request, text: { format } },
    // Unwrap exactly one completed JSON string. Grammar is not evidence of
    // semantic correctness. Do not extract a quoted substring from prose.
    decode(raw, complete) {
      if (complete !== true || typeof raw !== 'string') return null;
      let text;
      try { text = JSON.parse(raw); } catch { return null; }
      return typeof text === 'string' && rule.check(text) ? text : null;
    },
  };
}
