import { selectRange } from './word-budget.mjs';
import { countWords } from './word-range.mjs';

// A range in a quoted request, program specification, subtask or earlier
// draft cannot set a target for this reply. Stay silent on ambiguity.
const external = /\b(?:previously|prior|last (?:draft|reply|message)|before|same (?:voice|style|tone|format|structure|approach)|usual|above|below|already|(?:we|as|you|i) (?:agreed|discussed|requested|mentioned|sent|supplied|shared)|of (?:this|that|the attached) (?:report|article|paper|email|message|text|passage|document)|earlier|that (?:one|version)|it again|continue|history|context|elsewhere|yesterday|tomorrow i|our (?:conversation|discussion)|my (?:original|draft)|you (?:know|saw|have)|reference|follows|following|excerpt|example|quotation|quotes?|feedback|passage|original text|input|source|data|report says|told|describes?|fictional prompt)\b/i;
const mixed = /\b(?:if|unless|would rather|could be|possible|ideally|aim (?:at|for)|try to|target|optional|approximately|loosely|normally|typically|estimat\w*|allow\w*|somewhere|rough|around|about \d|give or take|recommended|suggest\w*|negotiable|one of|either|instead|alternative|limit for|more or less|fine too|per|each|both (?:messages|parts)|apiece|altogether with|excluding|exclude|outside|except|not counting|body only|subsection|section|intro|opening (?:part|sentence|line)|closing (?:part|sentence|line)|title of|headline of|subject line|word count|also|additionally|then|afterwards|followed|beforehand|two separate|options?|versions?|drafts|captions|descriptions|summaries|outputs|paragraphs? each|or (?:a|an|one|just|less|more)|or \d)\b/i;
const actions = /\b(?:in (?:the|my) (?:app|site|project)|program|outputs?|tools?|returns|validat\w*|implement\w*|spec\w*|features?|plugin|api|ui|form|generator|prompt|template|regex|algorithm|automati\w*|command|config\w*|script|files?|commit|patch|install|deploy|debug|function|repository|directory|external|look at|access|review|summari[sz]er|classif\w*|extract\w*|edits?|rewrite|revise|rework|changes? to|convert|proofread|submit|upload|post (?:it|this)|send (?:it|this)|create (?:a |an )?(?:tool|system)|make (?:sure|it so) (?:it|the) (?:can|will)|explain how|how (?:can|to|should)|help me (?:learn|understand)|without writing|do nothing|hold off|wait|until|later|not yet)\b/i;
const direct = /^(?:in (?:between )?\d{2,3}(?: *[-–] *| (?:to|and) )\d{2,3} words,? )?(?:(?:can|could|will|would) you )?(?:please )?(?:draft|write|compose|craft|create|prepare|give me|produce|i need|we need|i['’]d like) (?!this\b|it\b|that\b|one like\b)/i;
const prose = /\b(?:announcement|update|blurb|message|notice|advisory|note|paragraph|summary|caption|reminder|letter|invitation|post|e-?mail|description|introduction|story|bio|biography|article|alert|brief|statement|copy|speech|toast|recap|handoff|handover|release notes?|newsletter|bulletin|appeal|reply|text|memo|apology|welcome|pitch|explanation|sign)\b/i;

export function draftTarget(request) {
  if (typeof request !== 'string' || request.length < 30 || request.length > 2048 ||
      /[\x00-\x1f\x7f-\x9f\u2028\u2029]/u.test(request)) return null;
  const text = request.trim().replace(/ +/g, ' ');
  if (!direct.test(text) || !prose.test(text.split(/[.!?;]/, 1)[0]) ||
      external.test(text) || mixed.test(text) || actions.test(text) ||
      /\b(?:rule|task|requirement|challenge|policy|assignment|exercise|example|instruction|count|limit|constraint) (?:of|for|that|saying|requiring) (?:a|an|the|each|writers?|students?|they|you)\b/i.test(text) ||
      /(?:[^0-9 ]:|\b(?:if|or|but) (?:possible|necessary|allowed|you)\b)/i.test(text)) return null;
  // "Exactly two sentences" concerns layout. Leave that constraint in
  // the actual request. Only the selector sees this temporary view.
  const probe = text
    .replace(/\bexactly (?=(?:[1-6]|one|two|three|four|five|six) (?:sentence|line)s?\b)/gi, '')
    .replace(/\. Say that /g, '. Mention that ');
  const range = selectRange(probe);
  if (!range) return null;
  const [lo, hi] = range;
  if (hi > 120) return null;
  return { lo, hi, aim: lo + Math.round((hi - lo) * 0.75) };
}

// Experimental local role suffix. Only the three bounded integers can
// cross into the trusted text. No answer, source or user prose is copied.
export function draftCue(request) {
  const budget = draftTarget(request);
  if (!budget) return '';
  const { lo, hi, aim } = budget;
  return 'For this single draft aim for ' + aim + ' words total. The allowed range is ' + lo + ' to ' + hi +
    ' words. Plan enough detail to reach the minimum using only the supplied facts. Keep the requested structure.' +
    ' Count silently, adjust within the range, and output only the draft.';
}

// This is a measurement, never acceptance, a rewrite or a retry request.
export function draftMeasure(request, answer) {
  const target = draftTarget(request);
  if (!target || typeof answer !== 'string' || !answer.trim() || answer.length > 16384) return null;
  const words = countWords(answer);
  if (!words) return null;
  const { lo, hi } = target;
  return { words, lo, hi, offset: words - Math.max(lo, Math.min(hi, words)) };
}
