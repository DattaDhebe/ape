import { objectShape } from './accept.mjs';

// Compile host-selected constraints once. The portable object validator
// checks the original JSON before we inspect decoded string values.
export function checkedShape(spec) {
  const bad = () => { throw new TypeError('Invalid JSON field list.'); };
  if (typeof spec !== 'string' || !spec || spec.length > 1200) bad();
  const checks = new Map();
  const fields = spec.split(',').map(field => {
    const colon = field.indexOf(':');
    if (colon < 1) bad();
    const key = field.slice(0, colon);
    const type = field.slice(colon + 1);
    if (type === 'time') {
      checks.set(key, value => /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value));
    } else if (type.startsWith('enum/')) {
      const labels = type.slice(5).split('/');
      const allowed = new Set(labels);
      if (labels.length < 2 || labels.length > 32 || allowed.size !== labels.length ||
          labels.some(label => !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(label))) bad();
      checks.set(key, value => allowed.has(value));
    } else return field;
    return key + ':string';
  });
  const shape = objectShape(fields.join(','));
  if (!checks.size) return shape;
  return text => {
    if (!shape(text)) return false;
    const row = JSON.parse(text);
    for (const [key, check] of checks) if (!check(row[key])) return false;
    return true;
  };
}
