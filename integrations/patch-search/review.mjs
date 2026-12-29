import { types } from 'node:util';
import { findPatch as search } from './index.mjs';
export { singleEdits } from './index.mjs';

// Validate the host boundary separately from the frozen search. Do not
// consume custom iterators, inherited values, accessors or partial runs.
function copy(list, min, max, item) {
  if (types.isProxy(list) || !Array.isArray(list) || Object.getPrototypeOf(list) !== Array.prototype ||
      Object.hasOwn(list, Symbol.iterator) || list.length < min || list.length > max) throw Error();
  return Array.from({ length: list.length }, (_, i) => {
    const descriptor = Object.getOwnPropertyDescriptor(list, i);
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) throw Error();
    return item(descriptor.value, i);
  });
}

function suites(result) {
  return copy(result, 2, 2, (suite, index) => copy(suite, 2 + index, 100, value => {
    if (typeof value !== 'boolean') throw Error();
    return value;
  }));
}

export function findPatch({ source, approved, signal, check } = {}) {
  return search({ source, approved, signal,
    check: typeof check === 'function' ? async (text, abort) => suites(await check(text, abort)) : undefined });
}
