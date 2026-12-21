import { jsonObject } from './json-object.mjs';

// Compile a trusted schema once. The reply never supplies field names, types
// or retry instructions. Restrict the portable CLI to small flat records.
export function objectShape(spec) {
  const bad = () => { throw new TypeError('Invalid JSON field list.'); };
  if (typeof spec !== 'string' || !spec || spec.length > 1200) bad();
  const fields = new Map();
  for (const entry of spec.split(',')) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}:(string|boolean|integer)$/.test(entry)) bad();
    const [key, type] = entry.split(':');
    if (fields.has(key) || fields.size === 16 || key === 'constructor' || key === 'prototype') bad();
    fields.set(key, type);
  }
  return text => {
    if (typeof text !== 'string' || text.length > 65536 || new TextEncoder().encode(text).length > 65536) return false;
    let row;
    try { row = JSON.parse(text); } catch { return false; }
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== fields.size) return false;
    // After JSON.parse has checked the grammar, hide quoted tokens before
    // counting members. This also catches duplicate escaped keys. Forbid
    // rounded fractions and exponents that parse as safe integers.
    const structure = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    if (structure.split(':').length !== fields.size + 1 || /\.|[0-9][eE]/.test(structure)) return false;
    for (const [key, type] of fields) {
      if (!Object.hasOwn(row, key)) return false;
      const value = row[key];
      if (type === 'integer' ? !Number.isSafeInteger(value) : typeof value !== type) return false;
      if (type === 'string' && /[\ud800-\udfff]/u.test(value)) return false;
    }
    return true;
  };
}

// The host owns the contract. Only a definite rejection followed by a
// definite pass can replace text. No parsing of logs or partial streams.
export function acceptJSON(text, validate) {
  const original = { text, accepted: false, changed: false };
  if (typeof text !== 'string' || text.length > 65536 || new TextEncoder().encode(text).length > 65536 ||
      /[\ud800-\udfff]/u.test(text) || typeof validate !== 'function') return original;
  function decision(value) {
    const result = validate(value);
    // Async validators are unsupported. Observe a rejected Promise while
    // declining both pending and resolved results as indeterminate.
    if (result instanceof Promise) result.catch(() => {});
    return result;
  }
  try {
    const first = decision(text);
    if (first === true) return { ...original, accepted: true };
    if (first !== false) return original;
    const candidate = jsonObject(text);
    if (candidate !== text && decision(candidate) === true) {
      return { text: candidate, accepted: true, changed: true };
    }
  } catch {
    // Leave recovery to the caller when its validator fails.
  }
  return original;
}
