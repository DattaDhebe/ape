import { oneObject } from './installed-json.mjs';
import { automaticJSON, rawJSON } from './raw-json.mjs';

// An output format can belong to software the user is asking about, a
// saved file, or a sample rather than the current assistant reply. Veto
// these cases even if the earlier raw-object recognizer matched.
const action = /\b(?:fix|debug|repair|patch|implement|replace|configure|reconfigure|enable|disable|install|deploy|refactor|modify|adjust|change|alter|tweak|update|upgrade|build|wire|hook up|set up|correct the|make (?:sure|it|my|the|this|our)|save|store|persist|redirect|write (?:to|into|out|a|the|my|this|our)|put (?:it|the|that|this)|dump (?:it|the|that|this)|pipe|overwrite|append|commit|push|post to|publish|upload|download|send to|run the|run this|execute|reproduce|help (?:me|us)|investigate|troubleshoot|look into|can (?:i|we)|(?:why|how|where) (?:is|can|does|would|should|did|to)|what (?:if|does|would|should))\b/i;
const program = /\b(?:api|endpoint|handler|controller|middleware|webhook|backend|frontend|server|cli|stdout|stderr|stdin|curl|terminal|script|command|application|service|microservice|tool|sdk|bot|program|codebase|module|parser|printer|serializer|linter|compiler|lambda|route|workflow|pipeline|plugin|config|configuration|settings|feature flag|database|repo|repository|bug|regression|test suite|unit tests?|test cases?|fixture|code review|merge request|pull request|readme|file|directory|folder)\b/i;
const destination = /\b(?:returns|produces|emits|outputs|responds|prints|generates|writes|should (?:return|emit|respond|print|output|generate)|needs to (?:return|emit|respond|print|output)|so (?:it|this|that)|instead of)\b|\b[\w-]+\.(?:json|jsonl|ya?ml|ini|md|txt|log|sql|toml|js|ts|py|sh)\b|(?:^|\s)(?:[a-z]:[\\/]|[./~]\/|\/\w)|\w+\(\)/i;

const indirect = /\b(?:runner|worker|daemon|process|task runner|job|adapter|binary|subprocess|entrypoint|executable|utility|is meant to|is supposed to|on success|on failure|spot the issue)\b|\b(?:get|have|let|force|allow|tell|make|want)\s+(?!me\b)[^.!?\n]{1,80}?\s+(?:return|emit|print|output|produce|respond|generate)\b/i;

export function otherOutput(request) {
  return typeof request !== 'string' || request.length > 8192 ||
    action.test(request) || program.test(request) || destination.test(request) || indirect.test(request);
}

export function replyRequested(request) {
  return !otherOutput(request) && rawJSON(request);
}

export function deliverObject(request, text) {
  if (otherOutput(request)) return text;
  const body = automaticJSON(request, text);
  return body !== text && oneObject(body) ? body : text;
}
