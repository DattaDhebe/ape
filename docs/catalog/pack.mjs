// Generated from profiles/catalog.mjs by eval/agent/catalog/report.mjs
// Lossless layout change for approved data only. Neither direction interprets
// fields as instructions or decides whether a task can use a different layout.
const encoder = new TextEncoder();
const reserved = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype', 'toJSON']
  .map(key => key.toLowerCase()));
const sensitive = /password|passwd|passphrase|secret|credential|apikey|accesskey|privatekey|authorization|auth$|token$/i;

function parse(text) {
  if (typeof text !== 'string' || text.length > 786432 || text.includes('\\')) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function literal(value) {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 && value <= 999999999;
  return typeof value === 'string' && value.trim() === value && value.normalize('NFC') === value &&
    /^[\p{L}\p{M}\p{Nd} .,()'+:/@%#¿¡!?°&’_-]{1,256}$/u.test(value) &&
    !/\p{Default_Ignorable_Code_Point}|^\p{M}|:\/\/|\bbearer +\S+|\b(?:sk[-_]|gh[porsu]_|github_pat_|xox[baprs]-|AKIA)[a-z0-9_-]{12,}/iu.test(value);
}

function layout(columns, rows) {
  if (!Array.isArray(columns) || columns.length < 2 || columns.length > 10 ||
      !columns.every(key => typeof key === 'string' && /^[a-z][a-zA-Z0-9]{1,47}$/.test(key) &&
        !reserved.has(key.toLowerCase()) && !sensitive.test(key)) ||
      new Set(columns.map(key => key.toLowerCase())).size !== columns.length ||
      !Array.isArray(rows) || rows.length < 8 || rows.length > 128 ||
      !rows.every(row => Array.isArray(row) && row.length === columns.length && row.every(literal))) return null;
  const lines = rows.map(row => JSON.stringify(row));
  if (new Set(lines).size !== lines.length) return null;
  return '{"columns":' + JSON.stringify(columns) + ',"rows":[\n' + lines.join(',\n') + '\n]}';
}

export function unpackCatalog(packed) {
  const table = parse(packed);
  if (!table || !Object.hasOwn(table, 'columns') || !Object.hasOwn(table, 'rows')) return null;
  const { columns, rows } = table;
  if (layout(columns, rows) !== packed) return null;
  const records = rows.map(row => Object.fromEntries(columns.map((key, i) => [key, row[i]])));
  const raw = JSON.stringify(records, null, 2);
  // A byte threshold is a filter, never a claim about tokens or cost.
  return encoder.encode(packed).length * 5 <= encoder.encode(raw).length * 4 ? raw : null;
}

export function packCatalog(raw) {
  const records = parse(raw);
  if (!Array.isArray(records) || records.length < 8 || records.length > 128 ||
      !records.every(record => record && typeof record === 'object' && !Array.isArray(record))) return null;
  const packed = layout(Object.keys(records[0]), records.map(Object.values));
  // Exact reconstruction also checks duplicate keys, key order, alternate
  // numeric spellings, whitespace and the schema of every subsequent record.
  return packed && unpackCatalog(packed) === raw ? packed : null;
}
