'use strict';

// Kept identical to the CLI predicate by test/accept-object.test.mjs.
window.apeOneObject = function oneObject(text) {
  if (typeof text !== 'string' || text.length > 65536 || /[\ud800-\udfff]/u.test(text)) return false;
  try {
    const root = JSON.parse(text);
    if (!root || typeof root !== 'object' || Array.isArray(root)) return false;
    const count = text.replace(/"(?:[^"\\]|\\.)*"/g, '""').split(':').length - 1;
    const stack = [root];
    let keys = 0;
    while (stack.length) {
      const value = stack.pop();
      if (value && typeof value === 'object') {
        if (!Array.isArray(value)) keys += Object.keys(value).length;
        for (const [key, child] of Object.entries(value)) {
          if (/[\ud800-\udfff]/u.test(key)) return false;
          stack.push(child);
        }
      } else if (typeof value === 'number' && !Number.isFinite(value) ||
          typeof value === 'string' && /[\ud800-\udfff]/u.test(value)) return false;
    }
    return keys === count;
  } catch {
    return false;
  }
};
