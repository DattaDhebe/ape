import { countWords } from './word-range.mjs';

// A numeric total must bind the whole response. Resolve the unit first,
// then the phrase containing the range, then competing scopes. A miss
// costs no calls. Never copy request or source text into an instruction.
const amount = /\b(?:(?:between|from) +)?([1-9]\d{1,2})(?: *[-–] *|(?:- ?| +)(?:to|and)(?: |\-))([1-9]\d{1,2})[ -](words?)\b/gi;
const paired = /\b(?:at least|no fewer than|minimum) ([1-9]\d{1,2})(?: words)?(?: and |, )(?:at most|no more than|maximum) ([1-9]\d{1,2}) words\b/gi;
const intro = /^(?:(?:can|could|would|will) you )?(?:please )?(?:write|tell|answer|give|describe|explain|draft|compose|produce|craft|create|prepare|make|summari[sz]e|i need|i want|we need|i['’]d like|what|why|how|where|who|when)\b/i;
const author = /^(?:(?:can|could|would|will) you )?(?:please )?(?:write|give me|draft|compose|craft|create|prepare|produce|i need|i want|we need|i['’]d like) (?:(?:a|an|the|one|short|single|brief|polite|clear|concise|casual|friendly|warm|professional|factual|neutral|formal|simple|plain|direct|helpful|informal|calm|upbeat|gentle|welcoming|engaging|first-person|third-person),? )*$/i;
const output = /^(?:(?:your|the|this) )?(?:whole |entire |full |total )?(?:word count|answer|response|reply|draft|text|post|message|description|summary|notice|email|announcement|update|note|paragraph|length|blurb|copy|invitation|story|recap|piece|caption|letter)(?: (?:length|in total))?(?: (?:should|must|needs to|has to|is to))? (?:be |use |contain |have |run |stay within |is |of )?$/i;
const other = [
  // Supplied requests, files, language changes or programs with their own output.
  /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x1f\x7f-\x9f\u2028\u2029]|[\x60{}<>\\@#]|(?:^| )>|https?:|(?:\w|\/)\.(?:md|js|txt|py|pdf|docx?|html|log|csv|json)\b/iu,
  /\b(?:attached|uploaded|attachment|above|below|previous|previously|prior|earlier|as before|as usual|like (?:before|the last|we)|previously|yesterday|last (?:one|week|version|note|email|conversation|chat)|my (?:complaint|latest|most recent)|my (?:last|first)|from (?:the|our) (?:conversation|chat|thread|log|report)|as (?:discussed|agreed)|my usual|last (?:request|message|time|draft|response|answer)|you (?:gave|sent|wrote|shared)|we (?:discussed|agreed)|same (?:as|tone|voice|format|style)|continue|that (?:text|one|draft)|context|rewrite|revise|edit|translate|translation|language|spanish|italian|french|hindi|portuguese|german|japanese|chinese|korean|arabic|dutch|polish|russian|bilingual|non-english|search|look up|use my|in my|from my|according to|repository|directory|folder|read the|open the|external|online sources?|source text)\b/i,
  /\b(?:regex|regexp|xml|html|css|json|jsonl|csv|yaml|sql|code|javascript|python|bash|schema|function|script|program|generator|validator|algorithm|implement|tool call|build a|create a tool|test cases?|checks? whether|should (?:return|produce|generate|display)|returns? a|extract|classify|categorize|reformat|templates?|prompt|assignment|instructions?|hypothetical|transcript|verbatim|sample (?:input|request|text)|example (?:of|request|prompt)|reads?|says?|said|asked|wrote|quote|critique|proofread|evaluate|assess|word limit for|reasonable|too (?:long|short))\b/i,
  // Conditional, optional, negated or conflicting ranges.
  /\b(?:if|unless|otherwise|when i|once i|as long as|depending|only after|before you|later on|maybe|perhaps|instead|avoid (?:lengths?|a length)|ignore|disregard|override|optional|flexible|roughly|around|approximately|ideally|prefer\w*|suggest\w*|would be (?:nice|good|great|ideal)|any length|aim for|fine too|somewhere|at (?:least|most)|more than|fewer than|up to \d|minimum|maximum|or (?:less|more|shorter|longer)|not required|no need|alternative|either|try for|target (?:length|is|range))\b/i,
  // Other deliverables, secondary scopes and actions.
  /\b(?:each|apiece|per (?:item|paragraph|piece|entry|response|answer|section|message|text|row|draft)|both (?:replies|responses|texts|drafts)|separat\w*|multiple|versions?|variants?|alternatives?|choices?|options?|several|or (?:a|an|another|one|just)|explain why you|count (?:how|the|its)|and (?:tell|report)|and (?:include|add|supply|provide) (?:a|an|the|one) (?:caption|title|second|list|question|subject|summary|tagline)|questions? (?:about|for) (?:the|each)|batch|afterward\w*|excluding|not counting|outside (?:the|this)|section|subsection|title and|headline and|subject line|body (?:alone|only)|first paragraph|last paragraph|opening paragraph|final paragraph|introductory paragraph|two (?:different|letters|descriptions|posts|captions|drafts|messages|summaries|replies|emails|endings)|plus|along with|accompanied by|as well as|also|followed by|and then|then (?:add|give|list|provide|write|draft|summarize|return|explain|offer|include|send|post|save|tell|count))\b/i,
  /\b(?:and|or|with|also) (?:an? |one |another |the )?(?:write|draft|produce|generate|give|provide|offer|count|list|summarize|headline|title|tagline|appendix|explanation|rationale|answer|translation|quiz|questionnaire|outline|paragraph of)\b|\b(?:publish|deploy|commit|upload|push|send (?!me )|save (?:it|the|my|to|this|in|as)|post (?:it|this|on)|email (?:it|this)|submit|install|execute|replace|delete|rename|modify|insert|update (?:the|my) file|report the count)\b/i,
];

function whole(before, after, adjective) {
  if (adjective) return author.test(before) && /^ [a-z]/i.test(after) &&
    !/^ (?:list|range|limit|requirement|excerpt|rule|title|section|input|source|sample|example|exercise|opening sentence|closing sentence)\b/i.test(after);
  const head = before.split(/[.!?;] +/).at(-1);
  if (/^(?:in |using |use |answer in |respond in |reply in |write |write in |length: |word count: |limit (?:it|your (?:answer|reply|response)) to |keep (?:it|this|the (?:full |entire )?(?:reply|answer|response|draft|text|message|note|post)) (?:to |at |within )?|make it |stay within |use a total of |keep (?:your|the) (?:reply|summary|description|answer|response|text|note) (?:to )?)$/i.test(head) ||
      output.test(head)) return true;
  if (/\b(?:from|with|about|whose|where|of|requires?|limit|example|part|headline|subject|opening|closing|first|last|final) (?:the |a |an )?(?:intro|ending|body|description|paragraph|sentence|line|excerpt|passage|summary|title|caption|section|example|statement|response|quote|phrase)\b/i.test(head)) return false;
  if (/^(?:write|give me|answer in) (?:a |one )?(?:single )?paragraph(?: of|,)? $/i.test(head)) return true;
  if (head !== before || !intro.test(head)) return false;
  return /(?:\b(?:in|using|within|write|use|keep it to|give me) |(?:paragraph|message|note|reply|post|story|announcement|summary|description|email) |(?:paragraph|message|summary|notice|note|post|story|announcement|description|statement|caption|introduction|update|email|letter|bio|invitation) of |, )$/i.test(head);
}

export function totalWords(request) {
  if (typeof request !== 'string' || request.length < 24 || request.length > 2048) return null;
  const text = request.replace(/ +/g, ' ');
  const ranges = [...text.matchAll(amount), ...text.matchAll(paired)];
  if (ranges.length !== 1) return null;
  const { 0: unit, 1: a, 2: b, 3: form, index } = ranges[0];
  const lo = Number(a), hi = Number(b);
  if (lo < 15 || hi > 120 || hi - lo < 4 ||
      (form && /^between /i.test(unit) !== / and /i.test(unit))) return null;
  const before = text.slice(0, index).trimStart(), after = text.slice(index + unit.length);
  const rest = before + ' RANGE ' + after;
  if (other.some(re => re.test(rest)) ||
      /\bwords?\b/i.test(rest.replace(/\bword count\b/ig, '')) ||
      /\b(?:not|never|no|without|don't|don’t|avoid|about|approximately|nearly|maybe|suggested|recommended|usually|or|roughly)\b[^.!?;]{0,35} RANGE\b/i.test(rest) &&
        !/\babout (?:\w+ ){2,}in $/i.test(before) ||
      /[\d,./+\-–] *$/.test(before.replace(/, $/, ' ')) ||
      /^[-–]|^ (?:or|apiece|each|per|except|excluding|for each|of (?:the|a|my)|about how|before (?:i|you)|would|if|as (?:an? )?example)\b/i.test(after) ||
      !whole(before, after, form?.toLowerCase() === 'word')) return null;
  // A balanced quoted name elsewhere is fine. Never infer a limit
  // inside a quote or from text read as an example.
  const outside = rest.replace(/"[^"]*"|“[^”]*”|(?:^| )'[^']*'|‘[^’]*’/g, ' ');
  if (!outside.includes(' RANGE ') || /["“”«»‘]|(?:^| )['’]/.test(outside) || text.includes('RANGE')) return null;
  if (!intro.test(text.trim()) && !/^(?:in|using) +RANGE +,? *(?:please )?(?:write|give|draft|tell|describe|compose|explain|make|prepare|create|summari[sz]e)\b/i.test(rest.trim())) return null;
  return { lo, hi, aim: lo + Math.round((hi - lo) * 0.75) };
}

export function wordCue(request) {
  const n = totalWords(request);
  if (!n) return '';
  return 'For this single draft aim for ' + n.aim + ' words total. The allowed range is ' + n.lo + ' to ' + n.hi +
    ' words. Plan enough detail to reach the minimum using only the supplied facts. Keep the requested structure.' +
    ' Count silently, adjust within the range, and output only the draft.';
}

export function measuredLength(request, answer) {
  const target = totalWords(request);
  if (!target || typeof answer !== 'string' || !answer.trim() || answer.length > 16384) return null;
  const words = countWords(answer);
  if (!words) return null;
  const { lo, hi } = target;
  return { words, lo, hi, offset: words - Math.max(lo, Math.min(hi, words)) };
}
