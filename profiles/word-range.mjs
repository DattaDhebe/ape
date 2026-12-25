// A single self-contained English draft in a read-only host. Leave the
// request and the first model call alone. Do not infer a range from data.
const controls = /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029]/u;
const writing = /^(?:(?:hi|hello)[,!.] )?(?:(?:could|can|would|will) you (?:please )?|please )?(?:write|draft|compose|prepare|create|craft|give me|produce|summari[sz]e|i need|we need)\b/i;
const type = /\b(?:summary|summari[sz]e|update|notice|announcement|alert|description|invitation|post|reminder|message|note|letter|blurb|e-?mail|introduction|intro|hand-?over|handoff|reply|response|paragraph|memo|bulletin|caption|bio|appeal|advisory|statement|recap|welcome|newsletter|press release|release notes|abstract|article)\b/i;
const decline = [
  /\b(?:if|conditional|contingent|pending|approval|approves?|later on|once i|when i|after i|should you|do nothing|first pass|or less|try|tries|one shot|no further|no changes)\b/i,
  /["“”«»\x60<>@{}[\]\/\\|#?]|(?:^|\s)['‘’]|(?:^|\s)\S+\.[a-z]{2,}\b/i,
  /\b(?:unless|maybe|might|perhaps|instead|ignore|disregard|override|pretend|hypothetical|example|sample|quote|quotation|says?|said|reads?|asked|told|previous|earlier|above|below|next time|later|future request|then|wait|only when|optional|roughly|approximately|ideally|up to|at least|at most|maximum|minimum|limit|soft|prefer|before you|should i|how to|prompts?|instructions?|transcript|logs?|input|source|template|placeholder|verbatim|copied|copy exactly|one pass|one draft only|try again|retry|retries|revise|revisions?|no more)\b/i,
  /\b(?:about|around|roughly|nearly) \d|\b(?:if|do not|don['’]t|not|never|avoid)\b[^.!]*\b(?:word|words|can|you|allowed|draft|write|try|again|retry|revise|continue|only)\b|\b(?:if possible|if needed|no follow[- ]?up|no extra|single pass|one attempt)\b/i,
  /\b(?:two|both|each|per|another|either|or|separate|also|additional|plus|versions?|variants?|alternatives?|multiple|compare|explain|analysis|rationale|reasons?|critique|evaluate|check|count|outline|translate|language|subjects?|signature|footnotes?|references?|list|bullets?|headings?|titles?|tables?|fields?|attachment|attached|formatting|code|json|xml|yaml|markdown|csv|html|labels?|classify|extract|sentences?|characters?|tokens?|lines?|section|parts?)\b/i,
  /\b(?:security|personal|password|account number|credentials?|secret|private|confidential|sensitive|permission|approved|approval|open the|read the|repository|repo|web|website|tools?|look up|fetch|documents?|files?|scripts?|commands?|functions?|tests?|commit|push|deploy|upload|download|change the|run the|save|edit|patch|fix|replace|delete|modify|rewrite|publish|submit|send|post it|email (?:it|this|that|the))\b/i,
];
const range = /\b(?:between +)?([1-9]\d{1,2})(?: *[-–] *| +(?:to|and) +)([1-9]\d{1,2})(?: +|-)(words?)\b/i;

function valid(lo, hi) {
  return Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && lo >= 15 && hi <= 200 && hi - lo >= 4;
}

export function draftRange(request) {
  if (typeof request !== 'string' || request.length > 2048 || request.length < 30 ||
      controls.test(request) || /[\r\n]|:(?!\d)/.test(request)) return null;
  const text = request.trim().replace(/ +/g, ' ');
  if (decline.some(re => re.test(text))) return null;
  const match = range.exec(text);
  if (!match || match.index > 180 || /\bwords?\b/i.test(text.replace(range, '')) ||
      /^between /i.test(match[0]) !== / and /i.test(match[0]) ||
      /[\d.,+\-–]\s*$/.test(text.slice(0, match.index))) return null;
  const lo = Number(match[1]), hi = Number(match[2]);
  if (!valid(lo, hi)) return null;
  const masked = text.replace(range, 'RANGE').replace(/^in RANGE,? /i, '');
  const head = masked.split(/[.!]/, 1)[0];
  if (!writing.test(head) || !type.test(head) ||
      /(?:\band|[.,!])\s*(?:draft|write|create|provide|give|include a)\b/i.test(text)) return null;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  // Require direct modification of the deliverable or a total length clause.
  const adjective = /^word$/i.test(match[3]) && type.test(after.split(/[.!]/, 1)[0]) &&
    !/[.!]/.test(before) && / (?:a|an|one|short|brief|concise|clear|friendly|formal|simple|polite|calm|warm|professional|plain|neutral|welcoming|direct|shorter|informal|upbeat|gentle|factual|positive) $/i.test(before);
  const clause = /^words$/i.test(match[3]) && (
    /^in $/i.test(before) || / (?:in|using|of|to|use|length of|total of|keep it to) $/i.test(before) ||
    /^between/i.test(match[0]) && / (?:be|it|reply|draft|email|summary|text|message|note|update|notice|post|description|announcement|reminder|paragraph) $/i.test(before)
  );
  return adjective || clause ? [lo, hi] : null;
}

export function countWords(text) {
  return text.split(/\s+/u).filter(word => /[\p{L}\p{N}]/u.test(word)).length;
}

// Only numbers and fixed feedback leave this module. Never quote a task,
// generated output or project data as a new instruction.
export function correction(bounds, answer) {
  if (!Array.isArray(bounds) || bounds.length !== 2 || !valid(bounds[0], bounds[1]) ||
      typeof answer !== 'string' || !answer.trim() || answer.length > 8192 || controls.test(answer) ||
      /[?\x60{}<>]|(?:^|\s)(?:sorry|cannot|can['’]t|unable|refuse|need (?:more|the)|permission|please provide|clarify|as an ai)\b/i.test(answer)) return null;
  const [lo, hi] = bounds;
  const n = countWords(answer);
  if (!n || n >= lo && n <= hi) return null;
  const target = Math.round((lo + hi) / 2);
  return { decision: 'block', reason: 'The draft has ' + n + ' words. ' +
    (n < lo ? 'Expand' : 'Shorten') + ' it to ' + lo + '–' + hi + ' words, aiming for ' + target +
    '. Keep all required facts and restrictions. Use no tools. Return only the revised draft.' };
}

// Opt-in, single-use interface for hosts that buffer an answer. Only
// enable in a text-only session with explicit permission for one retry.
export function draftCheck(request, { readOnly = false, retry = false } = {}) {
  let bounds = readOnly === true && retry === true ? draftRange(request) : null;
  return answer => {
    const active = bounds;
    bounds = null;
    return correction(active, answer);
  };
}
