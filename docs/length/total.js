// Shared by the local read-only study and the offline checker. The
// matcher reads ordinary English, never a task label, grade or answer.
(function (root) {
  'use strict';
  const range = /\b(?:(between|from) )?([1-9]\d{1,2})(?: *[-–] *|(?:- ?| )(to|and)(?: |-))([1-9]\d{1,2})[ -](words?)\b/gi;
  const limits = /\b(?:at least|no (?:fewer|less) than|minimum) ([1-9]\d{1,2})(?: words)?(?: (?:but|and) |, )(?:at most|no more than|maximum) ([1-9]\d{1,2})(?: words)?\b/gi;
  const direct = /^(?:(?:can|could|would|will) you )?(?:please )?(?:write|draft|describe|prepare|explain|tell|make|compose|create|craft|produce|give me|give|i need|i want|we need|i['’]d like|provide|summari[sz]e|answer)\b/i;
  const leading = /^(?:(?:can|could|would|will) you )?(?:please )?(?:write|draft|create|prepare|give me|provide|compose|produce|craft|i need|i want|we need|i['’]d like) (?:(?:a|an|one|single|short|friendly|formal|brief|factual|concise|warm|polite|professional|gentle|direct|first-person|third-person|casual|neutral|plain|inviting|helpful|welcoming|calm),? )*$/i;
  const scope = /^(?:(?:the |your )?(?:entire |full |whole )?(?:word count|length|answer|response|reply|draft|text|paragraph|message|note|blurb|update|story|email|summary|invitation|announcement|description|post|notice|letter|caption|piece)|it) (?:(?:must|should|needs to|has to) )?(?:be |have |contain |use |run |is |stay within )?$/i;
  const unit = /^(?:in |using |in (?:one|a single|a) paragraph of |use (?:a total of )?|write (?:in )?|answer in (?:a paragraph of )?|reply in |respond in |(?:please )?(?:keep|limit|make) (?:it|this|(?:(?:your|the) )?(?:full |whole |entire )?(?:reply|answer|message|response|draft|paragraph|text|summary|email|description|story|note|post|length)) (?:to |within |at )?|stay (?:within )?|length: |word count: |write (?:one|a single) paragraph, )$/i;
  const reject = [
    // Unsupported formats, external context and languages.
    /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x1f\x7f-\x9f\u2028\u2029]|[\x60@{}<>\\]|https?:|(?:^| )['‘’]|[\w/]\.(?:md|txt|py|js|docx?|csv|json|pdf|html)\b/iu,
    /\b(?:previous(?:ly)?|prior|earlier|as before|same (?:tone|voice|format|style)|as usual|like (?:before|last)|latest|inbox|(?:from|checking) my|last (?:reply|time|message|week|conversation|session|draft|version)|as discussed|above|below|attached|uploaded|attachment|you (?:wrote|sent|gave|shared)|we (?:discussed|agreed)|this (?:file|article|essay|paper|report|document)|our (?:chat|conversation|discussion)|my (?:last|first|latest|draft)|you know|discussed|story so far|last time|in my (?:file|document|email|message)|look up|based on (?:the|my|our)|reference (?:file|text)|before you|later on|when i|only after|wait (?:for|until)|from (?:our|my) (?:calendar|inbox|chat|file)|search (?:for|online)|directory|folder|repository)\b/i,
    /\b(?:non-english|translate|translation|bilingual|italian|french|german|dutch|spanish|chinese|japanese|korean|hindi|marathi|bengali|polish|portuguese|russian|arabic|urdu|greek|swedish|turkish|vietnamese|latin|welsh|danish|tamil)\b/i,
    // Code, examples, reported requests and secondary actions.
    /\b(?:regex|html|xml|jsonl?|csv|yaml|sql|javascript|python|bash|schema|program|script|generator|validator|function|algorithm|implement|automate|test cases?|test for|checks? whether|should (?:produce|display|return|generate)|returns? (?:true|false|a string)|classify|extract|templates?|prompt|instructions?|assignment|example (?:of|request|response)|sample (?:prompt|text|input)|says?|said|asked|told|wrote|quotes?|verbatim|transcript|evaluate|critique|proofread|rewrite|revise|copyedit|summari[sz]e (?:it|this|the previous)|hypothetical|count how|report (?:the|your) count|exercises?|glossary|reasonable|word limit for)\b/i,
    /\b(?:edit (?:the|a|this|my)|save (?:this|it|in|to|the)|post (?:it|this|on)|send (?:it|this|the)|email (?:it|this)|publish|upload (?:this|it)|deploy|commit|push|execute|run (?:a |the )?command|delete|submit|rename|replace|paste (?:it|this)|write to|modify)\b/i,
    // A conflicting instruction never becomes a target.
    /\b(?:ignore|override|disregard|flexible|maybe|prefer\w*|optional|ideally|roughly|approximately|either|alternative\w*|any length|would be (?:nice|great|ideal)|feel free|aim (?:at|for)|somewhere|fine too|suggested|suggestion|or (?:another|a|an|one|more|less|longer|shorter|just|whatever)|if (?:needed|applicable|convenient|possible|it|you|this|the|we|i)|unless|otherwise|depending|instead of|conditional|no need|not required|try for|no further|second draft|retry|try again)\b/i,
    /\b(?:apiece|each|both (?:responses|replies)|separately?|versions?|variants?|additionally|multiple|followed by|afterward\w*|along with|also|not counting|excluding|body (?:only|alone)|opening paragraph|final paragraph|closing paragraph|last paragraph|first paragraph|for every|per (?:item|row|section|description|message|entry|paragraph|part|minute)|two (?:different|posts|drafts|messages|summaries|emails|alternatives|letters|captions|descriptions)|plus (?:a|an|one|the)|and (?:a |an )?(?:headline|title|outline|caption|tagline|explanation|summary|rationale|quiz|bullet list)|(?:and|then|also) (?:give|supply|list|explain|add (?:a|an|one)|provide|draft|offer|create|compose|write|return|suggest|include a (?:separate|title|heading|headline|subject|list|summary|tagline|link)))\b/i,
  ];

  function binds(head, tail, adjective) {
    if (adjective) return leading.test(head) && /^ [a-z]/i.test(tail) &&
      !/^ (?:rule|section|headline|topic|title|paragraph followed|example|opening sentence|phrase|limit|list|requirement|range)\b/i.test(tail);
    if (unit.test(head) || scope.test(head)) return true;
    if (!direct.test(head) || /\b(?:headline|title|subject|body|conclusion|excerpt|intro|opening|ending|(?:first|last|second|final) (?:sentence|line|paragraph|question|step)|section|part|question|phrase|subheading|caption for the|for (?:a |the )?(?:paragraph|summary))\b/i.test(head)) return false;
    return /(?:\b(?:in|within|using|use|write|keep it to|give me) |(?:speech|paragraph|caption|description|introduction|note|invitation|message|announcement|summary|story|email|update|notice|post) (?:of )?|, )$/i.test(head);
  }

  function detect(request) {
    if (typeof request !== 'string' || request.length < 24 || request.length > 2048 || /[\x00-\x1f\x7f-\x9f]/.test(request)) return null;
    const text = request.trim().replace(/ +/g, ' ');
    const ranges = [...text.matchAll(range), ...text.matchAll(limits)];
    if (ranges.length !== 1) return null;
    const hit = ranges[0];
    const pair = hit.length === 3;
    const lo = Number(hit[pair ? 1 : 2]), hi = Number(hit[pair ? 2 : 4]);
    if (lo < 15 || hi > 120 || hi - lo < 4 ||
        (pair ? !/ words\b/i.test(hit[0]) : /^between /i.test(hit[0]) !== / and /i.test(hit[0]))) return null;
    const before = text.slice(0, hit.index), after = text.slice(hit.index + hit[0].length);
    // Remove the unit only for scope checks. Explicitly balanced quoted
    // names can appear elsewhere, but a range inside one is never used.
    const pieces = before.split(/[.!?;] +/);
    const head = pieces.at(-1);
    const rest = before + ' ' + after;
    if (reject.some(re => re.test(rest)) ||
        /["“«]/.test(before.replace(/"[^"]*"|“[^”]*”|«[^»]*»/g, '')) ||
        /["”»]/.test(after.replace(/"[^"]*"|“[^”]*”|«[^»]*»/g, '')) ||
        /\b(?:not|never|avoid|without|no|or|approximately|about|around|roughly|nearly|optional|preferably|normally|typically|between|from) (?:a |the )?$/i.test(head) ||
        /\b(?:do not|don['’]t|never|avoid|not|if|instead|should i|what if|can i|unless|no need)\b/i.test(head) ||
        /^(?:-|–| or\b| if\b| per\b| each\b| would\b| excluding\b| for (?:each|the (?:opening|body|intro))\b)/i.test(after) ||
        /\b\d+(?:[ -]|\s+(?:to|and) \d+ )words?\b|\b(?:at least|at most|minimum|maximum|more than|less than|fewer than) \d+ words?\b/i.test(rest)) return null;
    if (!binds(head, after, !pair && hit[5].toLowerCase() === 'word')) return null;
    const starts = direct.test(text) || /^(?:what|how|where|when|why|who)\b[^?]+\?/i.test(text) ||
      (head === before && /^(?:in |using )/i.test(head) && direct.test(after.replace(/^,? */, '')));
    if (!starts || /^(?:please )?(?:draft|write|compose|summari[sz]e) (?:it|that|this|one like)\b/i.test(text)) return null;
    return { lo, hi, aim: lo + Math.round((hi - lo) * 0.75) };
  }

  function cue(request) {
    const t = detect(request);
    if (!t) return '';
    return 'For this single draft aim for ' + t.aim + ' words total. The allowed range is ' + t.lo + ' to ' + t.hi +
      ' words. Plan enough detail to reach the minimum using only the supplied facts. Keep the requested structure.' +
      ' Count silently, adjust within the range, and output only the draft.';
  }

  function measure(request, answer) {
    const t = detect(request);
    if (!t || typeof answer !== 'string' || answer.length > 16384) return null;
    const words = answer.split(/\s+/u).filter(s => /[\p{L}\p{N}]/u.test(s)).length;
    if (!words) return null;
    return { ...t, words, offset: words - Math.max(t.lo, Math.min(t.hi, words)) };
  }

  const api = { detect, cue, measure };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DraftLength = api;
})(globalThis);
