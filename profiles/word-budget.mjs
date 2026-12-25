// Experimental. Only a host with explicit retry consent and no tool access
// may act on a match. The selector itself cannot determine trust or intent.
import { correction } from './word-range.mjs';

const interval = /\b(?:(between) )?([1-9]\d{1,2})(?: *[-–] *| (to|and) )([1-9]\d{1,2})[ -](words?)\b/gi;
const lead = /^(?:(?:could|can|would|will) you (?:please )?|please |help me )?(?:write|draft|compose|prepare|create|craft|give me|produce|summari[sz]e|sum up|describe|explain|turn (?:this|these notes) into|i (?:need|want)|i['’]d like|we need)\b/i;
const prohibited = [
  /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x1f\x7f-\x9f\u2028\u2029]|["«»“”\x60<>@{}[\]\/\\|#=]|(?:^|\s)['‘’]|\b\w+\.(?:md|txt|js|py|pdf|org|net|io|com|csv|json|docx?)\b/iu,
  // Avoid conditional, quoted, conflicting and single-attempt requests.
  /\b(?:if|unless|otherwise|before (?:you|writing)|only after|once i|when i|maybe|perhaps|wait for|pending|approval|permission|later on|ask me|ask how|ask for clarification|ignore|disregard|override|quote|quotation|said|says?|reads?|wrote|example of|sample (?:request|prompt|text)|prompt|template|transcript|verbatim|conditional|instructions?|instead write|first tell|previous|earlier|as above|see below|you sent|sent you|last time)\b/i,
  /\b(?:optional|roughly|approximately|ideally|around \d|about \d|nearly \d|prefer|flexible|free to|suggested|exactly|at (?:least|most)|up to \d|minimum|maximum|(?:more|fewer) than|or less|or more|soft limit|retry|retries|try again|follow[- ]?up|revision|revise|rewrite|second (?:try|pass|draft|attempt)|(?:one|single|first) (?:try|pass|attempt|shot|draft only|response only)|only once|once only|no further|no extra)\b/i,
  /\b(?:never|not|don['’]t|without|avoid|no)\b[^.?!]{0,48}\b(?:words?|length|limit|write|draft|respond|answer|repeat|continue|range|edit|apply)\b/i,
  // No multi-output, machine-readable, external or action requests.
  /\b(?:each|apiece|per (?:item|piece|section|version|paragraph)|multiple|(?:two|three|four|several|\d+) (?:drafts|options|versions|posts|notes|letters|captions|messages|emails|pieces)|separate|another|alternatives?|variants?|versions?|followed by|along with|plus|in addition|rationale|reasoning|analysis|critique|evaluate|proofread|translate|compare|classify|extract|functions?|commands?|scripts?|poems?|stanzas?|rhyming|lyrics|regex|code|patch|tests?|sql|json|csv|xml|html|yaml|markdown|table|bullets?|list of|fields?|stage directions|speaker labels?)\b/i,
  /\b(?:then|and|or|also|with)\s+(?:an? |the |one |please )?(?:write|draft|create|give|provide|suggest|explain|add|include|supply|return|produce|list|prepare|share|send|compose|summari[sz]e|email|note|summary|caption|headline|title|subject|post|tagline|outline)\b|\b(?:add|include|append|suggest|return|provide)\b[^,.!?;]{0,20}\b(?:headline|subject|list|commentary|title|explanation|outline|heading|notes?)\b/i,
  /\b(?:current|live|recent|latest|today['’]s|according to|based (?:solely )?on|from my|look up|look at|search|consult|fetch|internet|online|sources?|websites?|url|link|private|secret|personal details|password|credentials?|shared|photo|image|album|video|attached|attachment|uploaded|download|spreadsheet|document|inbox|calendar|database|repository|repo|folders?|files|read the|tools|save|edit|commit|deploy|publish|upload|push|send (?!me\b)|post it|email (?:this|it|that)|delete|mark it|wire it|rename|replace|run the|modify|open the)\b/i,
];

// Accept a single range only as a modifier of the whole deliverable,
// a length clause in that request or an explicit separate length sentence.
export function selectRange(request) {
  if (typeof request !== 'string' || request.length < 25 || request.length > 2048) return null;
  const normalized = request.replace(/ +/g, ' ');
  if (prohibited.some(re => re.test(normalized))) return null;
  const text = normalized.trim();
  const hits = [...text.matchAll(interval)];
  if (hits.length !== 1) return null;
  const { 0: match, 1: between, 2: low, 3: join, 4: high, 5: unit, index } = hits[0];
  const lo = Number(low), hi = Number(high);
  if (lo < 15 || hi > 200 || hi - lo < 4 || !!between !== (join?.toLowerCase() === 'and')) return null;
  const before = text.slice(0, index), after = text.slice(index + match.length);
  if (/[\d+\-–] *$|\d[.,]$/.test(before) || /^[-–]\w/.test(after) ||
      /\bwords?\b/i.test(before + ' ' + after) || /^ (?:or|limit|range|requirement|example|exercise|excerpt)\b/i.test(after)) return null;

  if (text.includes('§')) return null;
  const parts = (before + '§' + after).split(/[.!?;]\s+/);
  const clause = parts.find(p => p.includes('§'));
  const direct = parts.filter(p => lead.test(p.replace(/^in §,? /i, '')) &&
    !/^write §(?: total)?[,.!]?$/i.test(p) && !/^give me (?:just )?(?:one |a |the )?paragraph(?: without (?:a )?title)?[.!]?$/i.test(p));
  if (direct.length !== 1) return null;
  const task = direct[0];
  if (/^(?:in §,? )/i.test(task)) return /^words$/i.test(unit) ? [lo, hi] : null;
  if (task !== clause) {
    if (!/^words$/i.test(unit) || parts.indexOf(clause) < parts.indexOf(task) ||
        !/^(?:keep (?:it|this|the (?:whole |entire )?\w+) (?:to |within )?|use |make it |length: |write |(?:one |a single )?paragraph of |(?:it|the (?:note|message|story|reply|draft|text)) (?:needs to|must|should) be )§(?:\b| |[.,!?]|$)/i.test(clause)) return null;
    return [lo, hi];
  }
  const prefix = task.split('§')[0];
  if (/\b(?:first|last|opening|closing|introductory) (?:line|sentence|part|section|chapter|paragraph)\b/i.test(prefix)) return null;
  if (/^word$/i.test(unit)) {
    const modifiers = prefix.replace(lead, '').trim().replace(/^(?:an?|the|one)\b */i, '');
    if (!/^(?:(?:brief|short|friendly|warm|direct|simple|polite|neutral|professional|clear|plain|factual|gentle|informal|formal|calm|concise)(?:,? |$)){0,3}$/i.test(modifiers) ||
        !/^ [a-z]/i.test(after)) return null;
  } else if (!/(?:\b(?:in|using|of|use|within|write|give me|to|keep it|make it)\s+|, )$/i.test(prefix) &&
      !(between && /\b(?:it|note|reply|message|post|email|paragraph|summary) $/i.test(prefix))) return null;
  return [lo, hi];
}

export function lengthGuard(request, { textOnly = false, allowRetry = false } = {}) {
  let bounds = textOnly === true && allowRetry === true ? selectRange(request) : null;
  return answer => {
    const current = bounds;
    bounds = null;
    return correction(current, answer);
  };
}
