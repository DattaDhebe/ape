// Pure data adapter for a separately authorized JSON attachment. No file,
// environment or network access. Never apply this to instructions or source.
export const maxBytes = 256 * 1024;
const encoder = new TextEncoder();
const size = text => encoder.encode(text).length;
const bounded = text => typeof text === 'string' && text.length <= maxBytes && size(text) <= maxBytes;
const scalar = v => v === null || typeof v === 'boolean' ||
  typeof v === 'string' && v.isWellFormed() ||
  typeof v === 'number' && Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v));
const header = names => Array.isArray(names) && names.length > 0 && names.length <= 64 &&
  new Set(names).size === names.length && names.every(k => typeof k === 'string' &&
    /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k));
const validRows = (columns, rows) => header(columns) && Array.isArray(rows) && rows.length >= 2 &&
  rows.every(row => Array.isArray(row) && row.length === columns.length && row.every(scalar));
const indents = { none: '', two: '  ', four: '    ', tab: '\t' };

function encode(source) {
  if (!bounded(source) || !source.startsWith('[')) return null;
  const records = JSON.parse(source);
  if (!Array.isArray(records) || records.length < 2) return null;
  const columns = Object.keys(records[0]);
  if (!header(columns)) return null;
  const rows = [];
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
    const keys = Object.keys(record);
    if (keys.length !== columns.length || keys.some((key, i) => key !== columns[i])) return null;
    rows.push(Object.values(record));
  }
  if (!validRows(columns, rows)) return null;
  const eol = source.includes('\r') ? '\r\n' : '\n';
  const end = source.endsWith(eol);
  const layout = Object.keys(indents).find(k =>
    JSON.stringify(records, null, indents[k]).replaceAll('\n', eol) + (end ? eol : '') === source);
  // Exact rendering rejects duplicate keys, alternate number spellings,
  // escapes changed by parsing, mixed line endings and unknown formatting.
  if (!layout) return null;
  const text = JSON.stringify({ columns, rows, ape: [1, layout, eol, end] });
  return size(text) < size(source) ? text : null;
}

function decode(text) {
  if (!bounded(text)) return null;
  const { columns, rows, ape } = JSON.parse(text);
  if (!Array.isArray(ape) || ape.length !== 4 || !validRows(columns, rows)) return null;
  const [version, layout, eol, end] = ape;
  if (version !== 1 || typeof layout !== 'string' || !Object.hasOwn(indents, layout) ||
      !['\n', '\r\n'].includes(eol) || typeof end !== 'boolean') return null;
  // Reject a compact but overlarge expansion before copying field names.
  const keyBytes = columns.reduce((n, k) => n + k.length + 3, 0);
  if (rows.length * keyBytes > maxBytes) return null;
  const records = rows.map(row => Object.fromEntries(columns.map((k, i) => [k, row[i]])));
  const source = JSON.stringify(records, null, indents[layout]).replaceAll('\n', eol) + (end ? eol : '');
  return bounded(source) ? source : null;
}

// Keep the original unless an exact, strictly shorter round trip succeeds.
export function compactRows(source) {
  if (typeof source !== 'string') throw new TypeError('Expected a JSON string.');
  try {
    const text = encode(source);
    if (text && decode(text) === source) return text;
  } catch { /* Unsupported input stays byte-for-byte identical. */ }
  return source;
}

// Explicit restore only. The representation is reversible, not authenticated.
export function restoreRows(text) {
  try {
    const source = decode(text);
    if (source && encode(source) === text) return source;
  } catch { /* Only accept canonical APE output. */ }
  return null;
}
