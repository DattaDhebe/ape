import { parseFields as recognize, copyFields as extract } from './pick.mjs';

// "The keys" can mean a list of property names. "Row 2" can mean the
// second row even when an earlier record has a property named row.
// Position-based selectors always defer. Literal collection keys need quotes.
const collections = /^(?:fields?|keys?|values?|properties|records?|items?|rows?|objects?|entries|columns?|attributes?)$/i;
const positions = /^(?:rows?|records?|items?|entries|entry|objects?|positions?|indexes|index|lines?|elements?|numbers?)$/i;
const quoted = (request, name) => new RegExp('(["\\x60\\x27])' + name + '\\1').test(request);

export function parseFields(request) {
  const query = recognize(request);
  if (!query) return null;
  const { keys, where } = query;
  if (keys.some(k => collections.test(k) && (where || !quoted(request, k)))) return null;
  if (where && positions.test(where.key)) return null;
  return query;
}

export function copyFields(request, text) {
  return parseFields(request) ? extract(request, text) : null;
}
