import { createHash } from 'node:crypto';

// Approval belongs to the local host. The user text cannot opt a guide in.
// Only the bounded, reviewed appendix is eligible for selection.
export const start = '<!-- APE independent references -->';
export const end = '<!-- /APE independent references -->';
const word = s => s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
const intent = [
  /\b(?:what|which|how|where|when|who|can|could|would|is|does|are|do|que|cual\w*|cuant\w*|donde|cuando|como|quien|pued\w*|quel\w*|ou|quand|comment|combien|est|peu\w*|pourr\w*|faut)\b[^?]*\?/,
  /\b(?:fix|correct|repair|make|edit|patch|implement|update|modify|adjust|change|verify|run|help|find|look up|list|check|extract|send|show|tell|provide|give|return|reply|respond|answer|output|pick|choose|label|categorize|classify|write|prepare|create|draft|compose|summari[sz]e|explain|describe|advise|need)\b/,
  /\b(?:corrig\w*|corrij\w*|repar\w*|arregl\w*|cambi\w*|actualiz\w*|implement\w*|ajust\w*|modifi\w*|verifi\w*|ejecut\w*|necesit\w*|busc\w*|indic\w*|devuelv\w*|dame|dime|extrae\w*|encuentr\w*|elige\w*|seleccion\w*|clasifi\w*|contesta\w*|respond\w*|redact\w*|escrib\w*|prepar\w*|explic\w*|resume\w*)\b/,
  /\b(?:rectifi\w*|met\w* a jour|execut\w*|test\w*|cherch\w*|besoin|precis\w*|indiqu\w*|trouv\w*|donn\w*|renvoi\w*|extra\w*|choisi\w*|class\w*|selectionn\w*|repond\w*|redig\w*|ecri\w*|conseill\w*|decri\w*|expliqu\w*)\b/,
];

// An explicit name alone cannot rule out a comparison, quoted example,
// follow-up question or request that refers to the rest of the guide.
const uncertain = [
  /\b(?:across|among\w*|between|vs|versus|compar\w*|contrast\w*|differ\w*|relative to|either|both|other\w*|another|else\w*|every\w*|each|multiple|several|overall|global\w*|collective\w*|all (?:the |of |our )?(?:venues|places|entries|locations|sites|policies|museums|branches|options|of them|six)|any other|second (?:one|place|location)|rest of|combined?|respectively|same as|earlier|previous\w*|instead|rather|except|excluding|unlike|maybe|perhaps|uncertain|unclear|unsure|forgot|guess|suppose|assume|not (?:sure|certain|at|about|for|the|from)|torn|undecided|same (?:one|place)|or not|something else|one of (?:them|these|those)|that other|cannot remember|which of (?:them|these|those)|don['’]?t (?:know|use|remember)|ignore|disregard|without using|do not (?:use|consult)|wait|cancel)\b/,
  /\b(?:entre|frente|amb[oa]s|otr[oa]s?|demas|tod[oa]s|cada|varios|diferenc\w*|distint\w*|conjunt\w*|resto|anterior\w*|mismo que|en vez|sino|salvo|excepto|menos|quizas?|tal vez|en general|recuerd\w* si|es posible que|duda\w*|no (?:se|estoy|recuerdo|us\w*|consult\w*|es|era)|sin (?:usar|consultar)|ignor\w*|supong\w*|espera\w*|cancela\w*)\b/,
  /\b(?:parmi|autres?|tou[st]|toutes|chac\w*|deux|plusieurs|ailleurs|ensemble|reste|preced\w*|sembl\w*|plutot|sauf|hormis|incertain\w*|peut[- ]etre|je crois|semble|je ne|hesit\w*|doute\w*|oubli\w*|ne (?:sais|suis|pas|consulte\w*)|pas (?:sur|certain|celui|pour|de)|sans (?:utiliser|consulter)|attend\w*|annul\w*)\b/,
  /\b(?:guide\w*|manual\w*|handbook\w*|sections?|seccion\w*|appendi\w*|reference\w*|prompts?|instruction\w*|consigne\w*|examples?|ejempl\w*|exemple\w*|literal\w*|quoted?|citation\w*|translat\w*|tradu\w*|rewrite|rephrase|reformul\w*|wording|phrases?|frases?|logs?|sample\w*|templates?|plantill\w*|mention\w*)\b/,
];

function choose(names, request) {
  if (typeof request !== 'string' || request.length > 2048 || /(?:https?:|\.\.\/)/i.test(request) ||
      /[^\p{Script=Latin}\d /:,.!?¿¡()+%_’'-]/u.test(request) ||
      /(^|[^\p{L}])['’]|['’](?!\p{L})/u.test(request)) return;
  const s = word(request).replace(/ +/g, ' ');
  const hits = names.filter(name => s.includes(word(name)));
  if (hits.length !== 1) return;
  const name = word(hits[0]);
  const [before, after, extra] = s.split(name);
  if (before.includes(':') || extra !== undefined || !/(?:^|[ (?¿¡])$/.test(before) || !/^(?:$|[ ,)!?:]|\.(?: |$)|'s\b)/.test(after)) return;
  const rest = before + ' ' + after;
  if (uncertain.some(re => re.test(rest)) || !intent.some(re => re.test(rest))) return;
  const tokens = new Set(rest.match(/[a-z]+/g));
  if (names.some(n => n !== hits[0] && tokens.has(word(n).split(' ')[0]))) return;
  return hits[0];
}

export function selectSection(source, request, approvedSha256) {
  if (typeof source !== 'string' || source.length > 32768 || !source.isWellFormed() ||
      typeof approvedSha256 !== 'string' || createHash('sha256').update(source).digest('hex') !== approvedSha256 ||
      source.split(start).length !== 2 || source.split(end).length !== 2) return source;
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  if (/[\r\n]/.test(source.replaceAll(nl, ''))) return source;
  const offset = source.indexOf(start);
  const close = source.indexOf(end);
  const first = offset + start.length + nl.length;
  if (first >= close || (offset && !source.slice(0, offset).endsWith(nl)) ||
      !source.startsWith(nl, first - nl.length) || !source.slice(first, close).endsWith(nl) ||
      (source.length !== close + end.length && !source.startsWith(nl, close + end.length))) return source;
  const blocks = new Map(), keys = new Set();
  let name;
  for (const line of source.slice(first, close - nl.length).split(nl)) {
    const heading = /^## (\p{Script=Latin}{2,30}(?: \p{Script=Latin}{2,30}){1,5})$/u.exec(line);
    if (heading) {
      name = heading[1];
      const key = word(name).split(' ')[0];
      if (keys.has(key) || blocks.size === 16) return source;
      keys.add(key);
      blocks.set(name, line + nl);
    } else {
      if (!name || (line && !/^[\p{L}\d]/u.test(line)) || /[#<>@~\x60\x00-\x1f]/.test(line)) return source;
      blocks.set(name, blocks.get(name) + line + nl);
    }
  }
  if (blocks.size < 2 || [...blocks].some(([n, s]) => !s.slice(n.length + 3).trim())) return source;
  const selected = choose([...blocks.keys()], request);
  if (!selected) return source;
  return source.slice(0, first) + blocks.get(selected) + source.slice(close);
}
