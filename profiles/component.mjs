import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { deferGuide, inventory } from '../docs/defer/guide.mjs';

// A host may omit only separately approved, independent background. Do
// not infer approval, aliases or section boundaries from the user's text.
function record(value, fields) {
  return value && typeof value === 'object' && !types.isProxy(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === fields.length && fields.every(key => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return field?.enumerable && Object.hasOwn(field, 'value');
    });
}

const tasks = [
  // Editing needs both an action and a code target.
  [/\b(?:fix|repair|correct|patch|update|adjust|implement|corrig\w*|corrij\w*|arregl\w*|repar\w*|modifi\w*|rectifi\w*|actualiz\w*)\b/,
    /\b(?:solve|function|funcion|fonction|code|codigo|tests?|pruebas?|\w+\.js)\b/],
  [/\bjson\b/],
  [/\b(?:labels?|classif\w*|categor\w*|etiquet\w*|clasific\w*|classer?|clase|queues?|cola|routing|routage|prioridad|priorite|priority)\b/],
  [/\b(?:write|draft|compose|prepare|send|escrib\w*|redact\w*|redig\w*|ecri\w*|responde|repond\w*)\b/,
    /\b(?:e-?mail|text|messag\w*|note|memo|reply|notice|response|announcement|letter|update|texto|mensaj\w*|nota|aviso|carta|correo|respuesta|reponse|courri\w*|annonce|avis|mot|lettre)\b/],
];

// Refuse wording about the scope of the material. Negations and counts
// about business facts (such as "two people without tickets") are data.
const broader = [
  /\b(?:guides?|guidance|handbooks?|manual\w*|guia\w*|manuel\w*|consignes|instru\w*|reference\w*|referencia\w*|sections?|seccion\w*|apartad\w*|rubriqu\w*|context\w*|document\w*|chapter\w*|capitul\w*|chapitr\w*|source[s]?|fuentes?|agents\.md|claude\.md)\b/,
  /\b(?:compar\w*|versus|vs|across|alternativ\w*|candidat\w*|global\w*|combined?|conjunto|ensemble|otros?|otras?|other|another|autres?|elsewhere|previous|instead|anterior\w*|precedent\w*|rest of|resto|reste du|several|varios|varias|plusieurs)\b/,
  /\b(?:unknown|unclear|unsure|uncertain|maybe|perhaps|might|possibly|confus\w*|forgot\w*|deciding|whether to|if you|if i|unless|quiza\w*|dud\w*|segur[oa]|no (?:se(?! ha\b)|estoy|sabemos)|sin confirmar|tal vez|hesit\w*|peut-etre|ne sai\w*|ne suis|pas sur|incertain\w*|ignor\w*|undecided|tentativ\w*|or should|not sure|not certain|dont know|don't know|indecis\w*|posible\w*)\b/,
  /\b(?:do not|don't|never|skip|avoid|wait|until|hold off|not yet|permission\w*|approval|autori\w*|permit\w*|nunca|no (?:uses|hagas|leas|limites|reduzcas|cambies)|espera|hasta que|permiso|attend\w*|jamais|pas encore|ne (?:lis|modifi\w*|limite\w*|change\w*|restre\w*))\b/,
  /\b(?:quot\w*|tradu\w*|translat\w*|paraphr\w*|rephras\w*|reformul\w*|example\w*|ejempl\w*|exempl\w*|input data|pasted|mentions?|literal\w*|logs?|template|snippet|sample|prompt\w*|phrase\w*|typo|imagine\w*|supong\w*|suppos\w*|hypothet\w*)\b/,
];

function component(request, keys) {
  if (typeof request !== 'string' || request.length > 2048 ||
      /[^\p{Script=Latin}\p{M}0-9 .,:;!?¿¡()_'’%+-]/u.test(request) ||
      /(?:^|[^\p{L}])['’]|['’](?!\p{L})/u.test(request)) return;
  const ids = [...request.matchAll(/[a-z]+ *- *\d+/gi)];
  if (ids.length !== 1) return;
  const [{ 0: key, index }] = ids;
  if (!keys.has(key) || !/(?:^|[\s(¿¡])$/.test(request.slice(0, index)) ||
      !/^(?:$|[\s),;!?]|[.:](?:\s|$))/.test(request.slice(index + key.length))) return;
  const text = request.replace(key, ' ').normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('’', "'").toLowerCase().replace(/ +/g, ' ');
  const words = new Set(text.toUpperCase().split(/[^A-Z]+/));
  for (const name of keys) if (words.has(name.split('-')[0])) return;
  if (broader.some(r => r.test(text)) || tasks.filter(set => set.every(r => r.test(text))).length !== 1) return;
  return key;
}

// Prepare immutable choices once per reviewed guide. The caller must bind
// this snapshot to the exact guide in the native session before using it.
// This function never reads files, executes tools or rewrites a request.
export function prepareGuide(source, approval) {
  const unchanged = () => source;
  try {
    if (typeof source !== 'string' || source.length > 32768 || !record(approval, ['sha256', 'references']) ||
        approval.sha256 !== createHash('sha256').update(source).digest('hex')) return unchanged;
    const refs = approval.references;
    if (types.isProxy(refs) || !Array.isArray(refs) || Object.getPrototypeOf(refs) !== Array.prototype ||
        refs.length < 2 || refs.length > 16 || Reflect.ownKeys(refs).length !== refs.length + 1) return unchanged;
    const sections = inventory(source);
    const ids = new Map();
    for (let i = 0; i < refs.length; i++) {
      const field = Object.getOwnPropertyDescriptor(refs, i);
      if (!field?.enumerable || !record(field.value, ['key', 'number'])) return unchanged;
      const { key, number } = field.value;
      if (typeof key !== 'string' || !/^[A-Z]{2,12}-\d{1,6}$/.test(key) ||
          !Number.isSafeInteger(number) || number < 1 || number > sections.length ||
          ids.has(key)) return unchanged;
      const tags = sections[number - 1].title.match(/[a-z]+-\d+/gi);
      if (tags?.length !== 1 || tags[0] !== key ||
          !sections[number - 1].title.split(/[\s():•,]+/u).includes(key)) return unchanged;
      ids.set(key, number);
    }
    const { files } = deferGuide(source, [...ids.values()]);
    const choices = new Map();
    for (const [id, number] of ids) {
      const part = files['ape-ref-' + number + '.md'];
      if (source.split(part).length !== 2) return unchanged;
      const rest = source.replace(part, '').normalize('NFKC').toUpperCase().replace(/\s*\p{Dash}\s*/gu, '-');
      if (rest.match(/[A-Z]+-\d+/g)?.includes(id)) return unchanged;
      const text = Object.values(files).reduce((s, piece) => piece === part ? s : s.replace(piece, ''), source);
      if (!text.includes(part)) return unchanged;
      choices.set(id, text);
    }
    const keys = new Set(ids.keys());
    return request => choices.get(component(request, keys)) ?? source;
  } catch {
    return unchanged;
  }
}
