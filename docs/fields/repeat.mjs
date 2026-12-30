import { parseFields, copyFields } from './lookup.mjs';

// An owner must confirm this projection. The sentence is never interpreted
// as permission. Only a single catalogue ID can vary after approval.
const line = text => typeof text === 'string' && text.length <= 1024 &&
  !/[\p{C}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u.test(text) && text.trim() === text && text.length > 0;
const key = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const id = /^[A-Z]{1,12}-?[0-9]{1,12}$/;
const fieldNames = text => [...text.matchAll(/[A-Za-z0-9_-]+/g)];
const row = obj => !!obj && typeof obj === 'object' && !Array.isArray(obj);

// The serialized text is validated again by the duplicate-safe typed reader.
// A proposal never contains the original sentence, answer or other file values.
export function proposal(file, text, example) {
  if (!line(example) || typeof file !== 'string' || !/^(?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9_-]*\.json$/.test(file) ||
      file.length > 110 || typeof text !== 'string' || text.length > 65536) return null;
  try {
    const index = example.indexOf(file);
    if (index < 0 || example.lastIndexOf(file) !== index || /[A-Za-z0-9_./\\-]/.test(example[index - 1] ?? '') ||
        /^[A-Za-z0-9_/\\-]|\.[A-Za-z]/.test(example.slice(index + file.length))) return null;
    const words = fieldNames(example.slice(0, index) + ' '.repeat(file.length) + example.slice(index + file.length));
    const codes = words.filter(([word]) => id.test(word));
    if (codes.length !== 1) return null;
    const [[code]] = codes;
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || rows.length < 2 || !rows.every(row)) return null;
    const names = Object.keys(rows[0]);
    if (!names.length || names.length > 64 || !names.every(k => key.test(k)) ||
        !rows.every(r => Object.keys(r).length === names.length &&
          names.every(k => Object.hasOwn(r, k) && (r[k] === null || typeof r[k] !== 'object')))) return null;
    const selectors = names.filter(k => rows.some(r => r[k] === code));
    if (selectors.length !== 1) return null;
    const [selector] = selectors;
    const stem = code.replace(/\d+$/, '');
    const ids = rows.map(r => r[selector]);
    if (new Set(ids).size !== rows.length ||
        !ids.every(value => typeof value === 'string' && id.test(value) && value.replace(/\d+$/, '') === stem)) return null;
    const fields = words.map(([word]) => word).filter(word => names.includes(word) && word !== selector);
    if (!fields.length || fields.length > 12 || new Set(fields).size !== fields.length) return null;
    const options = { file, selector, fields, stem, offset: codes[0].index };
    if (extract(options, text, code) === null) return null;
    return options;
  } catch { return null; }
}

function extract({ file, selector, fields }, text, value) {
  const query = 'From ' + file + ', return ' + fields.join(', ') + ' where ' + selector + '="' + value + '" as JSON';
  const parsed = parseFields(query);
  if (!parsed || parsed.path !== file || parsed.where?.key !== selector || parsed.where.value !== value ||
      !parsed.where.quoted || parsed.keys.length !== fields.length ||
      !fields.every((k, i) => parsed.keys[i] === k)) return null;
  return copyFields(query, text);
}

// Build a private, in-memory matcher. Keep the fixed parts of the request
// and the approved projection. Never reuse the first record's answer.
export function bindRequest(example, options) {
  const { offset, stem } = options;
  const start = example.slice(0, offset);
  const code = /^[A-Z]{1,12}-?[0-9]{1,12}/.exec(example.slice(offset))?.[0];
  if (!code || !code.startsWith(stem)) return () => null;
  const end = example.slice(offset + code.length);
  return (request, text) => {
    if (!line(request) || !request.startsWith(start) || !request.endsWith(end) ||
        request.length <= start.length + end.length) return null;
    const value = request.slice(start.length, request.length - end.length);
    if (!id.test(value) || value.replace(/\d+$/, '') !== stem) return null;
    return extract(options, text, value);
  };
}
