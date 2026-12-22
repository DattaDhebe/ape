import { testSummary } from '../../../profiles/test-request.mjs';

// Recognition is independent of permission. Only the host can select the
// test runner, confine its effects and authorize the file and current turn.
const uncertain = /\b(?:actually|do nothing|skip (?:this|that)|no longer|forget it|said|write (?:an? )?(?:email|tutorial|guide|document)|i (?:will|plan|might|would)|you (?:might|could|would)|(?:after|when|once|before) (?:i|we|they)|once i|when ready|after (?:dinner|lunch|work|midnight)|maybe|possibly|perhaps|unless|until|later|eventually|tomorrow|instead|pretend|imagine|simulate|hypothetical|whether|might|should i|would it|can i|could i|can we|should we|how (?:to|can|do|would)|rather than|instructions?|prompts?|examples?|quotes?|transcripts?|log says|says?|asked|wrote|told|discuss|describe|explain|translate|rephrase|proofread|tutorial|plan(?:ning)?|suggest|draft|review only|permission|approval|approve|authorize|pending|allowed|untrusted|ignore (?:the )?(?:request|instructions?|previous)|external|remote|download|upload|deployment|production|publish|push|install|terminal|commands?|shell|npm|pnpm|yarn|pytest|integration|e2e|smoke|unit|subset|specific tests?|selected tests?|test names?|full (?:report|output|logs?)|verbose|timings?|wait|pause|cancel|scratch that|hold off|only if|if (?:needed|necessary|possible|you|we|it|that|there|they|time|approved|allowed|requested|available|safe|everything|the (?:tests?|build|suite|fix|change)))\b/i;
const denied = /\b(?:not|never|don't|cannot|can't|shouldn't|mustn't|without|skip|avoid|no|stop|delay|defer|omit|refrain)\b[^.?!]{0,52}\b(?:save|saving|write|writing|run|rerun|running|execute|executing|checks?|tests?|test suite|tools?|edits?|editing|fix|patch|do (?:this|it)|proceed)\b/i;
const change = /\b(?:fix|repair|change|patch|correct|modify|implement|update|adjust|replace|edit|save|write|refactor|resolve|restore|apply|rewrite)\b/i;
const check = /\b(?:run|re-?run|execute)\s+(?:(?:the|all|our|this|my|entire|full|project(?:'s)?|local|default|whole|complete)\s+){0,4}(?:tests|test suite)\b/gi;
const first = /^(?:\s+(?:now|once|first))?\s+before\s+(?:you\s+)?(?:any\s+|the\s+|making\s+|applying\s+|writing\s+|saving\s+|starting\s+){0,3}(?:chang\w*|edit\w*|fix\w*|patch\w*|touch\w*|sav\w*|modify\w*|modifications?|updat\w*|repair\w*|work\w*|code|doing anything)\b/i;
const later = /^(?:\s+(?:again|once more|a second time))?(?:\s+(?:after(?:wards?)?|once (?:you|it|the)|when (?:you|it|the)|at the end|on the saved|following the))\b/i;

function plain(request) {
  if (typeof request !== 'string' || request.length > 2048 || request.length < 12 ||
      /[^\x20-\x7e]|["\x60<>#$@\\|&;]|(?:^|\s)'|https?:|\.\.|:\s/.test(request)) return '';
  const text = request.trim().replace(/ +/g, ' ');
  return uncertain.test(text) || denied.test(text) ? '' : text;
}

// Recognize an ordered repair and a request to test the saved result. A
// request to check only the initial files cannot activate checks on save.
export function testOrder(request) {
  const text = plain(request);
  const matches = [...text.matchAll(check)];
  if (!matches.length || matches.length > 2 || !change.test(text)) return null;
  let before = false, after = false;
  for (const m of matches) {
    const left = text.slice(0, m.index);
    const right = text.slice(m.index + m[0].length);
    const clause = left.split(/[.?!]/).at(-1).trim();
    if (/\b(?:if|unless|until|only|don't|not|without|could|would|can|must)\b/i.test(
      clause.replace(/^(?:could|would|can) you\b/i, '')) ||
      /^(?:\s+again)?\s+(?:if|unless|for|except|in|on (?!the saved)|with|using|through|via|from|at (?!the end)|against|only|when ready|as needed)\b/i.test(right)) return null;
    const pre = first.test(right) || /^ first\b/i.test(right) ||
      /\b(?:first|start by|begin by),?(?: please)?$/i.test(clause);
    if (pre) {
      if (after || before || !change.test(right)) return null;
      before = true;
      continue;
    }
    if (after || clause && !/\b(?:and|then|also|please|(?:can|could|would) you|finally|when done|once saved|afterwards?|after (?:you save|saving|the (?:fix|edit|patch|change))),?$/i.test(clause) && !/(?:,|, please)$/.test(clause) ||
        /\bbefore\b/i.test(right.split(/[.?!]/)[0]) ||
        !/^(?:$|[.,!?]|\s+(?:again|once|a second time|after\w*|when|at|on|following|and|then|please|to)\b)/i.test(right)) return null;
    const following = later.test(right) ||
      /\b(?:after (?:saving|editing|you save|the (?:fix|edit|patch|change))|once saved|when done|finally|then|afterwards?),?$/i.test(clause);
    if (!following && !(change.test(left) && (/\b(?:and|then|also|please|and please)$/i.test(clause) ||
        /^(?:(?:could|would|can) you )?(?:please)?$|^(?:could|would|can) you$/i.test(clause)))) return null;
    after = true;
  }
  if (before && !after) {
    const end = text.slice(matches[0].index + matches[0][0].length);
    after = /\b(?:save|fix|repair|patch|change|edit)\b[^?!]*\b(?:re-?run (?:them|it)|run (?:them|it) (?:again|once more))\b(?: afterwards?| after (?:saving|the fix))?[.!?]?$/i.test(end);
  }
  return after ? (before ? 'both' : 'after') : null;
}

// A host with compact reporting enabled can lead a requested report with a
// stable status line. Keep the original output for an ambiguous request.
export function reportRequested(request) {
  const text = plain(request);
  return !!text && (!!testOrder(text) || !change.test(text) && !![...text.matchAll(check)].length);
}

export function testLine(counts, stage) {
  if (!['initial', 'saved', 'current'].includes(stage) || !testSummary(counts)) return null;
  const { total, passed, failed, skipped, cancelled, todo } = counts;
  const state = failed || cancelled ? 'FAIL' : skipped || todo ? 'INCOMPLETE' : 'PASS';
  return 'Project tests (' + stage + ' files) ' + state + '. ' + total + ' total, ' +
    passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped, ' + cancelled +
    ' cancelled, ' + todo + ' todo.';
}

// Per turn, for one separately approved target. Call only after a successful
// full read, save, or completed manual check. The host must serialize these
// and await the response before the next operation. Never infer events from
// assistant text. A missing result means return the original tool response.
export function createTestFeedback({ request, approved, check: run } = {}) {
  const order = approved === true && typeof run === 'function' ? testOrder(request) : null;
  let initial = order === 'both';
  let busy = false, disabled = false;
  return async event => {
    if (!order || disabled) return null;
    if (busy) {
      disabled = true;
      return null;
    }
    if (event === 'checked') initial = false;
    if (event !== 'saved' && !(initial && event === 'read')) return null;
    initial = false;
    busy = true;
    try {
      const counts = await run();
      const stage = event === 'read' ? 'initial' : 'saved';
      const text = testLine(counts, stage);
      if (!text) disabled = true;
      return disabled ? null : { stage, text };
    } catch {
      disabled = true;
      return null;
    } finally {
      busy = false;
    }
  };
}
