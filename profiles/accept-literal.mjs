// The host sets the contract once. Never look for labels inside prose or
// choose among multiple candidates. No normalization of identifiers.
export function literalCheck(mode, spec) {
  if (typeof spec !== 'string' || spec.length > 1200) return null;
  const parts = spec.split('/');
  let allowed;
  if (mode === '--label') {
    const labels = new Set(parts);
    if (labels.size < 2 || labels.size > 32 || labels.size !== parts.length ||
        parts.some(s => !/^\p{L}[\p{L}\p{M}\p{N}_-]{0,63}$/u.test(s) || /\p{Default_Ignorable_Code_Point}/u.test(s))) return null;
    allowed = value => labels.has(value);
  } else if (mode === '--id') {
    const [prefix, digits, absent] = parts;
    if (parts.length !== 3 || !/^[A-Z][A-Z0-9]{0,11}-$/.test(prefix) ||
        !/^(?:[1-9]|1[0-6])$/.test(digits) || !/^[A-Z][A-Z0-9_]{0,23}$/.test(absent)) return null;
    allowed = value => value === absent || (value.startsWith(prefix) &&
      value.length === prefix.length + Number(digits) && /^[0-9]+$/.test(value.slice(prefix.length)));
  } else return null;

  return text => {
    const declined = { accepted: false };
    if (typeof text !== 'string' || text.length > 65536 || new TextEncoder().encode(text).length > 65536) return declined;
    // Only ASCII space, tab and line endings are transport padding.
    let start = 0, end = text.length;
    while (start < end && /[ \t\r\n]/.test(text[start])) start++;
    while (end > start && /[ \t\r\n]/.test(text[end - 1])) end--;
    const whole = text.slice(start, end);
    if (allowed(whole)) return { accepted: true, text: whole, format: 'plain' };
    for (const [format, pattern] of [
      ['ticks', /^\x60([^\x60\r\n]+)\x60$/],
      ['bold', /^\*\*([^*\r\n]+)\*\*$/],
      ['fence', /^\x60{3}(?:text)?\r?\n([^\r\n]+)\r?\n\x60{3}$/],
    ]) {
      const match = pattern.exec(whole);
      if (match && allowed(match[1])) return { accepted: true, text: match[1], format };
    }
    return declined;
  };
}
