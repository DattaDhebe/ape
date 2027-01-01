import { candidate } from './model.mjs';

// Only the eight reviewed questions ask for precisely this format. Never
// interpret or open a path. The native agent eligibility policy is separate.
export function answerState(input, current) {
  if (typeof input !== 'string' || input.length > 24002) return null;
  const eol = input.match(/\r?\n/)?.[0];
  if (!eol || /[\r\n]/.test(input.split(eol).join(''))) return null;
  const tail = input.endsWith(eol) ? eol : '';
  const request = input.slice(0, input.length - tail.length);
  const state = candidate(request, current);
  if (!state) return null;
  const paths = state.latest.filter(line => line.startsWith('FAIL ')).map(line => line.slice(5));
  if (paths.length !== state.failures || !paths.length) return null;
  return { state, answer: paths.join(eol) + tail };
}
