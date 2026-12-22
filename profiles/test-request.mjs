import { types } from 'node:util';

// A selector is never authorization. A host must separately approve a single
// read-only test runner for the current project and turn. No command, test
// name, path or other argument is derived from the request.
const run = /(?:^|[.!]\s+)(?:please |(?:can|could|would) you (?:please )?)?(?:first,? )?(?:run|rerun|re-run) (?:(?:the|our|this|my) )?(?:(?:whole|full|entire|current|local) )?(?:(?:project(?:'s)?|local|full) )?(?:tests|test suite)\b/i;
const before = /^(?:\s+(?:now|first))?\s+before\s+(?:(?:you|we)\s+)?(?:(?:making|applying)\s+)?(?:(?:the|any|a)\s+)?(?:edit(?:s|ing)?|chang(?:e|es|ing)|fix(?:es|ing)?|save|saving|patch(?:es|ing)?|touch(?:ing)?|modify|modifying|modifications?|updat(?:e|ing)|repair(?:s|ing)?|alter(?:ing)?|work(?:ing)?)\b/i;
const edits = /\b(?:edit|fix|save|patch|correct|modify|repair|update|alter|change|replace|rewrite|implement|resolve|refactor|debug|adjust|restore|apply|commit|code changes?|changes? to)\b/i;
const uncertain = /\b(?:might|maybe|perhaps|later|eventually|delayed|tomorrow|someday|hypothetical|pretend|imagine|simulate|whether|unless|until|once|depending|assuming|only if|provided|afterwards|yesterday|earlier|previous|as usual|pending|wait|hold|pause|stop (?:here|now|the tests)|skip|avoid|instead of|rather than|no need|not yet|nowhere|postpone|discuss|advice|plan|tutorial|example|quote|sample|illustrate|translate|prompt|instructions?|asks?|asked|reader|message says|says?|wrote|saying|log reads|transcript|pasted|untrusted|attachment|typo|wording|rephrase|copy|ignore|override|bypass|permission|allowed|approval|authorized|secret|credentials?|password|private|remote|external|send|share|notify|email|production|server|staging|upload|deploy|download|publish|push|install|delete|remove|elsewhere|another project|other project|separate project|integration|unit tests?|e2e|smoke tests?|subset|specific tests?|commands?|terminal|shell|npm|pnpm|yarn|pytest)\b/i;

export function testTiming(request) {
  if (typeof request !== 'string' || request.length < 9 || request.length > 2048 ||
      /[^\x20-\x7e]|["\x60<>#$@\\|&;]|(?:^|\s)'|https?:|\.\.|:\s/.test(request)) return null;
  const text = request.trim().replace(/ +/g, ' ');
  const match = run.exec(text);
  if (!match || uncertain.test(text)) return null;
  if (match.index !== 0) return null;
  const first = match[0];
  const tail = text.slice(match.index + first.length);
  // Reject qualifications and indirect speech. Conditions on the output
  // (e.g. classify a failed build) may follow a complete directive.
  if (/^(?!$|[.!?,]|\s+(?:before|first|now|please|and|then|without)\b)/i.test(tail) ||
      /\b(?:only do|only run|do (?:this|it|that) if|if (?:permitted|authorized|approved|ready|safe|available|possible)|if (?:i|you|we) (?:can|agree|approve)|later on|defer|instruction|instead|do nothing|cancel|never mind|nevermind|do not proceed)\b/i.test(tail) ||
      /\b(?:not|don't|never|without|cannot|can't|won't|won't need to|no)\b[^.?!]{0,70}\b(?:run|rerun|running|execute|test|tests|tools?|commands?|test suite|do this|do it)\b/i.test(text) ||
      /\b(?:after|when|if|once|until|unless|except|provided|assuming|while|only)\b/i.test(tail.split(/[.!?]/, 1)[0].split(/\b(?:and|then)\b/i, 1)[0]) ||
      /\b(?:do not|don't|never|cancel|no longer|instead|actually|scratch that)\s*(?:[.!?,]|$)/i.test(tail)) return null;
  const cleaned = text.replace(/\b(?:without|don't|do not|never|no)\s+(?:any\s+)?(?:edit(?:s|ing)?|chang(?:e|es|ing)|modify(?:ing)?|touch(?:ing)?|sav(?:e|ing)|alter(?:ing)?)\b/gi, '')
    .replace(/\b(?:write|draft|give|compose|prepare) (?:me )?(?:a |an )?(?:brief |short |status )?update\b/gi, '');
  const changes = edits.test(cleaned.replace(/\b(?:a|an) (?:quick |short |status |brief )?update\b/gi, ''));
  if (before.test(tail) || changes && (/\bfirst\b/i.test(first) || /^ first\b/i.test(tail))) {
    return changes && /\b(?:fix|save|patch|repair|modify|edit|change|implement|update|correct)\b/i.test(tail) ? 'before' : null;
  }
  if (changes || /\b(?:before|after|elsewhere|then run|except|but only|on (?:a |the )?(?:different|other)|in (?:a |the )?(?:different|other))\b/i.test(tail)) return null;
  return 'now';
}

export function testSummary(counts) {
  const keys = ['passed', 'failed', 'skipped', 'cancelled', 'todo', 'total'];
  if (!counts || typeof counts !== 'object' || types.isProxy(counts) || Array.isArray(counts) ||
      Reflect.ownKeys(counts).length !== keys.length ||
      !keys.every(k => {
        const n = Object.getOwnPropertyDescriptor(counts, k)?.value;
        return Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
      })) return null;
  const { passed, failed, skipped, cancelled, todo, total } = counts;
  if (!total || passed + failed + skipped + cancelled + todo !== total) return null;
  return 'Project tests ran for this request on the initial files. ' +
    'Total ' + total + ', passed ' + passed + ', failed ' + failed + ', skipped ' + skipped +
    ', cancelled ' + cancelled + ', todo ' + todo + '.';
}

export async function requestedTests(request, { approved, check } = {}) {
  if (approved !== true || typeof check !== 'function') return null;
  const timing = testTiming(request);
  if (!timing) return null;
  try {
    const counts = await check();
    const text = testSummary(counts);
    if (text) return { timing, text };
  } catch {
    // No raw errors, report content or private paths enter context.
  }
  return null;
}
