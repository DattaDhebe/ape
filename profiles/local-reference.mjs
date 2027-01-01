import { createHash } from 'node:crypto';

// The trusted local host pins the exact guide and supplies a literal, separately
// approved reference block. No file discovery or authorization from request text.
const digest = text => createHash('sha256').update(text).digest('hex');
const words = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('’', "'");
const entire = input => input;
const boundaries = [
  // References outside the stated subject, comparisons, unknown scope.
  /\b(?:another|other\w*|elsewhere|else|alternative\w*|different|among\w*|across|between|compar\w*|contrast\w*|against|vs|versus|either|both|several|multiple|better|worse|best|worst|most|least|cheaper|cheapest|fastest|earliest|latest|anywhere|everything|everyone|everywhere|collective\w*|network[- ]wide|respectively|combined?|together|overall|global\w*|same as|rest of|one of the|except for|apart from|instead of|which (?:one|of|company|operator|service|place)|only (?:one|place|company|operator|provider|service)|(?:any|every|all|each|two) (?:the |of )?(?:\w+ ){0,2}(?:companies|providers?|operators?|sites?|places?|brands?|options?|routes?|entries|branches|locations?|places?|agencies|venues?|partners?|services?|networks?))\b/,
  /\b(?:entre|amb[oa]s|otr[oa]s?|demas|resto|varios|varias|salvo|todas?|todos|ningun[oa]?|junt[oa]s|distint\w*|diferenc\w*|mejor\w*|peor\w*|frente|en vez|lugar de|unica?|unico|alternativ\w*|general\w*|conjunto|cual de|que (?:operador|empresa|compania)|mas (?:barat\w*|rapid\w*|econom\w*)|cada (?:compania|empresa|operador))\b/,
  /\b(?:autres?|ailleurs|tous|toutes|chacun\w*|ensemble|parmi|plusieurs|plutot|seul\w* a|au lieu|sauf|reste|meilleur\w*|pire|differ\w*|laquelle|lequel|chacune|quelle (?:societe|entreprise|compagnie)|quel operateur|(?:moins|plus) (?:cher\w*|rapid\w*|econom\w*))\b/,
  // Prior context, uncertain identification, explicit exclusion, quoted text.
  /\b(?:above|before that|earlier|previous\w*|latter|former|yesterday|last time|as before|that one|same one|instead|remember|forget|forgot\w*|possibly|probably|assum\w*|think|guess|suppose|doubt\w*|uncertain|unsure|unclear|might|maybe|perhaps|not (?:certain|sure|about|from|for|at|the|use|consult|include)|don'?t (?:know|use|include|consult)|ignore|disregard|exclude|without (?:using|consulting)|mentioned|discussed|conversation|chat|handbook\w*|guide\w*|manual\w*|section\w*|context\w*|reference\w*|instruc\w*|prompt\w*|quot\w*|translat\w*|rephrase|spelling|sample\w*|legends?|example\w*|template\w*|logs?)\b/,
  /\b(?:anterior\w*|preced\w*|avant|plus haut|deja dit|derniere fois|premier cite|meme que|ultima vez|la de antes|recuerd\w*|olvid\w*|duda\w*|creo|quizas?|parece|pienso|tal vez|puede que|no (?:se|era|es|estoy|uses?|utilices?|consult\w*)|ignora\w*|sin (?:usar|consultar)|peut[- ]etre|je (?:ne|crois|pense)|semble|souviens|hesit\w*|doute\w*|incertain\w*|oubli\w*|pas (?:sur|certain|pour|de)|sans (?:utiliser|consulter)|exclu\w*|tradu\w*|convers\w*|ejemplo\w*|exemple\w*|consigne\w*|citation\w*|referencia\w*|seccion\w*|reformul\w*)\b/,
];

function match(entries, request) {
  if (typeof request !== 'string' || request.length > 3072 ||
      /[^\p{Script=Latin}\p{M}0-9 .,;:()?!¿¡’'%_+\-–—/$€£]/u.test(request) ||
      /(?:https?:|[^\p{L}]['’]|['’](?!\p{L}))/iu.test(request)) return;
  const normalized = words(request).replace(/ +/g, ' ');
  const candidates = entries.filter(({ title }) => normalized.includes(title));
  if (candidates.length !== 1) return;
  const [entry] = candidates;
  const [left, right, repeated] = normalized.split(entry.title);
  if (repeated !== undefined || !/(?:^|[ (¿¡—–]|[ld]')$/.test(left) ||
      !/^(?:$|[ ,;:!?)—–]|\.(?: |$)|'s\b)/.test(right)) return;
  const remainder = left + ' ' + right;
  const terms = new Set(remainder.match(/[a-z]+/g));
  if (terms.size < 2 || boundaries.some(rule => rule.test(remainder))) return;
  if (entries.some(e => e !== entry && terms.has(e.first))) return;
  return entry;
}

// Project setup is compiled once. Each turn either uses an exact original
// slice or falls back to the complete guide, even if a verification fails.
export function approvedReference(source, reference, approval) {
  if (typeof source !== 'string' || typeof reference !== 'string' || !source.isWellFormed() ||
      Buffer.byteLength(source) > 32768 || !reference || reference.length > source.length ||
      typeof approval !== 'object' || !approval || approval.guide !== digest(source) || approval.reference !== digest(reference) ||
      source.split(reference).length !== 2 || source.replaceAll('\r\n', '').includes('\r') ||
      (source.includes('\r\n') && source.replaceAll('\r\n', '').includes('\n'))) return () => source;
  const pos = source.indexOf(reference), nl = source.includes('\r\n') ? '\r\n' : '\n';
  const prefix = source.slice(0, pos), suffix = source.slice(pos + reference.length);
  if ((prefix && !prefix.endsWith(nl)) || (suffix && !reference.endsWith(nl) && !suffix.startsWith(nl)) ||
      /(?:\x60\x60\x60|~~~|<!--|-->)/.test(source)) return () => source;
  const entries = [];
  const keys = new Set();
  for (const line of reference.split(nl)) {
    const heading = /^## (\p{Script=Latin}{2,32}(?: \p{Script=Latin}{2,32}){1,5})$/u.exec(line);
    if (heading) {
      const title = words(heading[1]);
      const first = title.split(' ')[0];
      if (keys.has(first) || entries.length >= 16) return () => source;
      keys.add(first);
      entries.push({ first, title, lines: [line] });
    } else {
      if (!entries.length || (line && !/^[\p{L}\d]/u.test(line)) ||
          /[#<>@\x00-\x1f\x60~\p{Cf}\p{Zl}\p{Zp}]/u.test(line)) return () => source;
      entries.at(-1).lines.push(line);
    }
  }
  if (entries.length < 2) return () => source;
  for (const [i, entry] of entries.entries()) {
    entry.text = entry.lines.join(nl) + (i + 1 === entries.length ? '' : nl);
    if (!entry.lines.slice(1).join('').trim() ||
        entries.some(e => e !== entry && words(entry.text).includes(e.title))) return () => source;
  }
  if (entries.map(e => e.text).join('') !== reference) return () => source;
  return request => {
    const choice = match(entries, request);
    if (!choice) return source;
    const selected = prefix + choice.text + suffix;
    if (selected.length >= source.length || !selected.includes(choice.text)) return source;
    return selected;
  };
}

// Bind the project guide in the original client opening only. A continuation
// must repeat that opening. Tool output is never parsed or changed.
export function localReference(agent, source, reference, approval) {
  if (!['codex', 'claude'].includes(agent) || typeof source !== 'string' || !source) return entire;
  const select = approvedReference(source, reference, approval);
  return (packet, request) => {
    const selected = select(request);
    if (selected === source || request.includes(source)) return packet;
    const codex = agent === 'codex';
    const key = codex ? 'input' : 'messages';
    const messages = packet?.[key];
    if (!Array.isArray(messages) || packet.previous_response_id) return packet;
    const i = messages.findIndex(m => m?.role !== 'user' && m?.role !== 'developer');
    const opening = messages.slice(0, i === -1 ? messages.length : i);
    const users = opening.filter(m => m.role === 'user');
    if (users.length !== (codex ? 2 : 1)) return packet;
    const parts = users[0].content, last = users.at(-1).content;
    const type = codex ? 'input_text' : 'text';
    if (!Array.isArray(parts) || !Array.isArray(last) || last.at(-1)?.type !== type ||
        last.at(-1)?.text !== request || parts[0]?.type !== type || typeof parts[0].text !== 'string' ||
        parts[0] === last.at(-1)) return packet;
    const text = parts[0].text;
    if (text.split(source).length !== 2 ||
        JSON.stringify(opening).split(JSON.stringify(source).slice(1, -1)).length !== 2) return packet;
    const copy = structuredClone(packet);
    copy[key][opening.indexOf(users[0])].content[0].text = text.replace(source, () => selected);
    return copy;
  };
}
