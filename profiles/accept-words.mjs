import { countWords } from './word-range.mjs';

// Only the host sets the bounds. Neither the request nor the reply can
// change them. A passing count says nothing about factual accuracy.
export function wordCheck(spec) {
  if (typeof spec !== 'string' || !/^[1-9][0-9]{0,4}-[1-9][0-9]{0,4}$/.test(spec)) return null;
  const [lo, hi] = spec.split('-').map(Number);
  if (lo > hi || hi > 10000) return null;
  return text => {
    if (typeof text !== 'string' || text.length > 65536 || Buffer.byteLength(text) > 65536 ||
        /[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u.test(text)) return { accepted: false };
    const words = countWords(text);
    if (!words) return { accepted: false };
    if (lo <= words && words <= hi) return { accepted: true, text };
    const gap = words < lo ? lo - words : words - hi;
    const side = words < lo ? 'below the minimum' : 'above the maximum';
    return { accepted: false, reason: 'Reply declined. Counted ' + words +
      (words === 1 ? ' word, ' : ' words, ') + gap + ' ' + side + '.' };
  };
}
