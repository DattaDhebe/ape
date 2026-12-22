import { installedJSON, wantsObject } from './installed-json.mjs';

// A coding request may describe the desired output of an endpoint, file,
// tool or test. The phrase "only a JSON object" then constrains software,
// not the user's chat response. This separate veto cannot opt a task in.
const change = /\b(?:fix|change|alter|modify|adjust|adapt|set up|set|configure|setup|make|add|build|create|generate|code up|wire|install|write|save|store|persist|record to|export|redirect|append|log to|pipe|print to|put|commit|push|update|upgrade|convert the code|refactor|repair|debug|correct|replace|implement|ensure|enforce|require that|restrict|teach|handle|check|assert|run|test|cover|regression|extend|audit|review|investigate|trace|find out|support|propose|suggest|help|why|how|where|should|could we|would it|can I|can we|is it|does|did)\b/i;
const software = /\b(?:api|server|service|endpoint|route|handler|client|webhook|script|controller|command|cli|stdout|stderr|stdin|terminal|file|directory|folder|path|repository|repo|package|module|function|method|class|parser|serializer|helper|compiler|program|software|application|app|utility|tool|executable|dataset on disk|fixture|config(?:uration)?|settings|flag|tests?|assertions?|mock|stub|spec|pipeline|workflow|implementation|integration|documentation|format(?:ter)? settings|codebase|source code|backend|frontend|browser|page|button|form|component|pull request|patch|diff|model|agent|prompt|instruction|bot|database|table|query|migration|ci|sdk|lambda|middleware|library|plugin)\b/i;
const syntax = /(?:\b[\w-]+\.(?:json|toml|ya?ml|xml|csv|log|md|[cm]?[jt]sx?|sh|ps1|py|java|rs|cpp|go)\b|(?:^|\s)(?:[A-Za-z]:[\\/]|[./~]\/|\/\w)|\w+\([^\n]*\)|(?:\b(?:must|should|can|to|so|it|this|always|only|will)\s+)?(?:returns|emits|responds|prints|outputs|writes|produces)\b)/i;

export function codingRequest(request) {
  return wantsObject(request) && !change.test(request) && !software.test(request) && !syntax.test(request);
}

export function codingDelivery(request, answer) {
  return codingRequest(request) ? installedJSON(request, answer) : answer;
}
