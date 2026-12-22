import { rawJSON } from './raw-json.mjs';
import { jsonObject } from './json-object.mjs';

// The coding guide often accompanies source and examples. An ordinary
// request must explicitly ask for one raw object. Meta requests, edits,
// ambiguous references and control characters leave delivery unchanged.
export function wantsObject(request) {
  if (typeof request !== 'string' || request.length > 8192 ||
      /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(request) ||
      /\b(?:previous|last time|as before|same as|mentioned|instead|unsure|maybe|might|if needed|unclear|not sure|possibly|or else|either|alternative|optionally|should I|would you|how (?:do|can|would)|whether|suppose|imagine|before you|after you|later|first tell|these instructions|the prompt|asks?|asked|writes?|says?|said|examples?|samples?|transcript|test cases?|logs? say|quoted|literal|verbatim|documented|verif(?:y|ication)|validate|troubleshoot|correct|comment on|improve|implement|debug|patch|edit|deploy|install|commit|publish|rename|create a file|save to|apply|execute|run the|write a|script|template|snippet|explain|describe|discuss|code review|draft|specification|checklist|walkthrough|pseudocode|readme|diff|then|plus|another|multiple|also|both formats?|except when|unless)\b/i.test(request) ||
      /(?:^|\n)\s*(?:>|~~~|\x60\x60\x60)|(?:^|\s)(?:https?:|@|\.\.\/)|<\/?\w/i.test(request)) return false;
  return rawJSON(request);
}

// Count keys in syntactically valid text, then compare with the decoded
// tree. A repeated key (even an escaped alias) loses a member on parsing.
// Never serialize the value again. The original bytes are authoritative.
export function oneObject(text) {
  if (typeof text !== 'string' || text.length > 65536 || /[\ud800-\udfff]/u.test(text)) return false;
  try {
    const root = JSON.parse(text);
    if (!root || typeof root !== 'object' || Array.isArray(root)) return false;
    const count = text.replace(/"(?:[^"\\]|\\.)*"/g, '""').split(':').length - 1;
    const stack = [root];
    let keys = 0;
    while (stack.length) {
      const value = stack.pop();
      if (value && typeof value === 'object') {
        if (!Array.isArray(value)) keys += Object.keys(value).length;
        for (const [key, child] of Object.entries(value)) {
          if (/[\ud800-\udfff]/u.test(key)) return false;
          stack.push(child);
        }
      } else if (typeof value === 'number' && !Number.isFinite(value) ||
          typeof value === 'string' && /[\ud800-\udfff]/u.test(value)) return false;
    }
    return keys === count;
  } catch {
    return false;
  }
}

export function installedJSON(request, answer) {
  if (typeof answer !== 'string' || answer.length > 65536 || !wantsObject(request)) return answer;
  const body = jsonObject(answer);
  return body !== answer && oneObject(body) ? body : answer;
}
