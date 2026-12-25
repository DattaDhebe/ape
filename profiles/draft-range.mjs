// Experimental policy for single, self-contained drafting requests. This is
// never a permission check. The host must disable tools independently.
import { correction } from './word-range.mjs';

const count = /\b(?:(between) +)?([1-9]\d{1,2})(?: *[-–] *|(?:-? +)(to|and) +)([1-9]\d{1,2})(?: +|-)(words?)\b/gi;
const start = /^(?:(?:could|can|would|will) you (?:please )?|please )?(?:write|draft|compose|prepare|create|craft|give me|produce|send me|summari[sz]e|describe|explain|tell|turn these notes into|i need|we need)\b/i;
const prose = /\b(?:notice|post|alert|bulletin|label|pitch|speech|announcement|article|summary|explanation|update|email|e-mail|note|reminder|blurb|description|reply|message|welcome|introduction|letter|recap|newsletter|invitation|statement|advisory|memo|bio|abstract|apology|review|appeal|caption|toast|story|handover|handout|handoff|paragraph|text|copy|response|press release|release notes?|briefing|guide)\b/i;
const veto = [
  /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x1f\x7f-\x9f\u2028\u2029]|["«»“”\x60<>@{}[\]\/\\|#=]|(?:^|\s)['‘’]|\b\w+\.(?:md|txt|js|py|pdf|org|net|io|com|csv|json|docx?)\b/iu,
  // No value in a quotation, source, secondary item, example, hypothetical
  // or deferred instruction can authorize a follow-up on the full reply.
  /\b(?:if|unless|maybe|perhaps|suppose|skip (?:it|this|the draft)|instead|later|when i|after i|previous|earlier|as above|see below|once i|might|quote|quotation|sample (?:request|prompt|answer|note|text|draft)|template|example|prompt|ask (?:me|how|for|whether|before)|asks|says?|reads?|wrote|said|verbatim|ignored?|override|disregard|input|source|instructions?|transcript|logs?|feedback|discuss|critique|evaluate|clarify|approval|permission|before you|second (?:pass|try|attempt)|retries|retry|try again|one (?:attempt|pass|shot)|follow[- ]?up|revision|revise|revisit|no extra|once only|first draft only)\b/i,
  /\b(?:exactly|approx(?:imately)?|ideally|optional|prefer(?:red)?|flexible|roughly|at most|at least|minimum|maximum|up to \d|more than|fewer than|no need|no limits?|no length|without (?:a )?(?:limit|range)|anything|soft|alternativ\w*|or less|or more|ignoring)\b|\b(?:about|near|around) (?:\d|between)\b/i,
  /\b(?:never|not|don['’]t|without|avoid|no)\b[^.?!]{0,48}\b(?:words?|write|draft|limits?|range|length|respond|answer|try|rewrite|continue|repeat|edit|apply)\b/i,
  /\b(?:each (?:in|of|should|must|with|one|at|about)|per (?:item|piece|paragraph|version|section|day|week)|versions?|variants?|alternatives?|two drafts?|multiple|both drafts?|another|separate|along with|in addition|followed by|rationale|analysis|reasoning|plus|footer|footnote|subheadings?|companion|translate|compare|classification|classify|extract|code|functions?|patch|diff|json|yaml|csv|xml|html|table|commands?|scripts?|fields?|regex|sql)\b/i,
  /\b(?:also|and|or|then|first|next)\s+(?:an? |the |one |please )?(?:write|draft|create|give|provide|suggest|explain|add|include|supply|return|produce|list|prepare|share|send|compose|summari[sz]e|email|note|summary|caption|headline|post)\b|[.!?;]\s*(?:write (?!\d)|draft|compose|give|explain|produce|create|prepare)\b/i,
  /\b(?:add|include|provide|give|supply|offer|append|list|suggest|return)\b[^,.!?;]{0,20}\b(?:subject|heading|headline|list|examples?|links?|bullets?|commentary|word count|explanation|notes?|outline|reasons?)\b/i,
  /\b(?:(?:first|last|opening|closing|introductory|final) (?:section|line|paragraph|sentence|part|chapter)|(?:words? )(?:each|per|apiece)|\d+[- ]words? (?:limit|range|requirement|example|excerpt|exercise)|(?:an?|the) (?:extra|additional) (?:paragraph|line|list)|(?:and|or|with) (?:an? |the )?(?:headline|subject|title|subtitle|questionnaire|list|outline|tagline)|(?:two|three|four|several|\d+) (?:posts|articles|paragraphs|drafts|messages|captions|notes|emails|replies|descriptions)|(?:submit|wire it|before writing|ask me|first pass|pending|only after|hold off|wait until|do nothing|second draft|in the next turn|in a future|one try|once and|one draft only|no second|one response|one turn|single attempt|single pass))\b/i,
  // Unknown external materials and any request for side effects fall back.
  /\b(?:based on|according to|look up|look at|search|consult|fetch|sources?|recent|latest|current|live|today['’]s|real[- ]time|from my|given file|online|website|internet|attached|attachment|upload|download|repository|repo|folders?|files?|documents?|spreadsheets?|inbox|calendar|data|database|read|link|url|log in|account|credentials?|password|confidential|secret|private|personal details|tools|use a tool|save|edit|write to disk|commit|run the|install|deploy|post it|publish|push|send (?!me\b)|email (?:this|it|that)|delete|rename|replace|modify|open the)\b/i,
];

export function selectRange(request) {
  if (typeof request !== 'string' || request.length < 25 || request.length > 2048) return null;
  const normalized = request.replace(/ +/g, ' ');
  if (veto.some(pattern => pattern.test(normalized))) return null;
  const text = normalized.trim();
  const hits = [...text.matchAll(count)];
  if (hits.length !== 1) return null;
  const [hit] = hits;
  const [phrase, between, low, connector, high, unit] = hit;
  if (!!between !== (connector?.toLowerCase() === 'and')) return null;
  const lo = Number(low), hi = Number(high);
  const before = text.slice(0, hit.index);
  const after = text.slice(hit.index + phrase.length);
  if (lo < 15 || hi > 200 || hi - lo < 4 || /\bwords?\b/i.test(before + ' ' + after) ||
      /[\d+\-–] *$|\d[.,]$/.test(before) || /^[-–]\w/i.test(after) ||
      /\b(?:or|each) (?:an? |the )?(?:\d|between|more|fewer)/i.test(text)) return null;
  if (/^ long\b/i.test(after) && !/\bsingle paragraph, $/i.test(before)) return null;
  const leading = /^in $/i.test(before);
  const instruction = leading ? after.replace(/^,? */, '') : text;
  const head = instruction.split(/[.!?]/, 1)[0];
  if (!start.test(head) || !prose.test(head) && !/\b(?:describe|summari[sz]e|explain|tell)\b/i.test(head)) return null;
  if (unit.toLowerCase() === 'word') {
    const prefix = before.replace(start, '').trim().replace(/^(?:an?|one|the)\b */i, '');
    if (!/^(?:(?:brief|short|simple|neutral|polite|friendly|clear|upbeat|helpful|concise|factual|informal|formal|gentle|warm|professional|direct|calm|welcoming|reassuring|positive|casual|plain)(?:,? |$)){0,3}$/i.test(prefix) ||
        !prose.test(after.split(/[.?!]/, 1)[0])) return null;
  } else if (!leading && !/(?:\b(?:in|using|of|use|to|make it|aim for|keep it|must be|should be|length|length of|target|write)\s+|[.(,:!?] *)$/i.test(before) &&
    !(between && /\b(?:text|note|reply|draft|post|announcement|email|message|words|summary|notice|description|paragraph) $/i.test(before))) return null;
  if (/\b(?:from|of|in|for|with) (?:an?|the|each) (?:original|reference|passage|draft|section|part|first|last|opening|closing|introductory)\b/i.test(head)) return null;
  return [lo, hi];
}

// Use only with a host that owns the whole draft. The one-shot closure
// drops its state before making a decision. No prompt, reply or ID is stored.
export function lengthGuard(request, { textOnly = false, allowRetry = false } = {}) {
  let bounds = textOnly === true && allowRetry === true ? selectRange(request) : null;
  return answer => {
    const first = bounds;
    bounds = null;
    return correction(first, answer);
  };
}
