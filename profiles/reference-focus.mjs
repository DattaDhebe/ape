import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { inventory } from '../docs/defer/guide.mjs';

// Only an owner can label independent examples optional. The host supplies
// the reviewed digest and numbers separately from both the guide and prompt.
function plain(value, keys) {
  return value && typeof value === 'object' && !types.isProxy(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return field?.enumerable && Object.hasOwn(field, 'value');
    });
}

// Reject approximate keys, paths, duplicate IDs and references to another
// project. A bare key by itself is insufficient to establish a task.
function singleKey(text) {
  const ids = [...text.matchAll(/(?<![a-z])[a-z]+-\d+/gi)];
  if (ids.length !== 1) return;
  const [{ 0: key, index }] = ids;
  if (!/^[A-Z]{2,12}-\d{1,6}$/.test(key) ||
      !/(?:^|[\s(¿¡])$/.test(text.slice(0, index)) ||
      !/^(?:$|[\s),!?]|[.:](?:\s|$))/.test(text.slice(index + key.length))) return;
  return key;
}

const blocked = [
  // Comparisons, other references, and instructions about the guide itself.
  /\b(?:compar\w*|versus|vs|across|both|other|another|every|together|global\w*|combine\w*|remaining|previous|earlier|elsewhere|sections|handbooks|references|archives|all(?! tests\b)|(?:full|complete) (?:guide|handbook|context|manual)|entire|whole)\b/,
  /\b(?:amb[oa]s|otr[oa]s?|tod[oa]s?|resto|anterior\w*|diferencia\w*|secciones|referencias|autres?|ensemble|deux|tou(?:s|tes?)|precedent\w*|reste|integral\w*|complet[oa]?s?|differen\w*)\b/,
  // Restrictions, deferred work, and text that may just be an example.
  /\b(?:no|not|never|without|avoid|except|skip|instead|cancel|wait|hold|later|until|unless|approval|permission\w*|only use|use only|if (?:you|i|allowed|possible)|suppose|hypothetical|imagine\w*|pretend|perhaps|maybe)\b|\w+n't\b/,
  /\b(?:sin|nunca|omit\w*|ignor\w*|exclu\w*|esper\w*|luego|despues|hasta|permiso\w*|solo usa\w*|usa\w* solo|supong\w*|ne|pas|jamais|sans|attend\w*|plus tard|uniquement avec|utilise\w* uniquement|autorisa\w*|suppos\w*)\b|\bn'/,
  /\b(?:quot\w*|translat\w*|rewrite|prompt\w*|example\w*|sample|literal\w*|template|phrase|wording|logs?|says|sentence|spelling|pasted|mention\w*|instruction\w*|typo|agents?\.md|claude\.md)\b/,
  /\b(?:tradu\w*|plantilla|ejemplo\w*|frase|cita\w*|enunciado|instrucc\w*|exemple\w*|reformul\w*|consigne\w*|modele|orthographe|ortografia)\b/,
];

const actions = [
  /\b(?:fix|repair|correct|patch|update|modify|implement|change|use|extract|return|find|give|show|summari[sz]e|tell|classify|categorize|label|choose|assign|route|write|draft|compose|prepare|respond|reply|list|check)\b/,
  /\b(?:corrig\w*|corrij\w*|arregl\w*|repar\w*|modifi\w*|actualiza\w*|aplica\w*|extrae\w*|dame|indica\w*|devuelve|dime|clasific\w*|asigna\w*|elige|escrib\w*|redact\w*|responde|resume\w*)\b/,
  /\b(?:rectifi\w*|appliqu\w*|donne\w*|indiqu\w*|retrouve\w*|classe\w*|choisi\w*|redig\w*|ecri\w*|repond\w*)\b/,
  /\b(?:what|which|when|how|where|who|que|cual\w*|cuan\w*|como|donde|quien|quel\w*|combien|comment|quand|qui|ou)\b[^?]*\?/,
];

function requested(request) {
  if (typeof request !== 'string' || request.length > 2048 ||
      /[^\p{Script=Latin}0-9 .,:!?¿¡()_'’%-]/u.test(request.normalize('NFC')) ||
      /(?:^|[^\p{L}])['’]|['’](?!\p{L})/u.test(request)) return;
  const key = singleKey(request);
  if (!key) return;
  const text = request.replace(key, ' ').normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('’', "'").toLowerCase().replace(/ +/g, ' ');
  if (!actions.some(rule => rule.test(text)) || blocked.some(rule => rule.test(text)) ||
      /[a-z] ?- ?\d/.test(text) || request.slice(0, request.indexOf(key)).includes(':')) return;
  return key;
}

export function focusGuide(source, request, approval) {
  try {
    const key = requested(request);
    if (!key || typeof source !== 'string' || source.length > 32768 ||
        !plain(approval, ['sha256', 'references']) ||
        approval.sha256 !== createHash('sha256').update(source, 'utf8').digest('hex')) return source;
    const refs = approval.references;
    if (types.isProxy(refs) || !Array.isArray(refs) || Object.getPrototypeOf(refs) !== Array.prototype ||
        refs.length < 2 || refs.length > 16 || Reflect.ownKeys(refs).length !== refs.length + 1) return source;

    // inventory skips fenced headings and counts physical lines. Slice the
    // original string to retain its BOM, line breaks and final whitespace.
    const sections = inventory(source);
    const offsets = [Number(source.startsWith('\uFEFF'))];
    for (const match of source.matchAll(/\n/g)) offsets.push(match.index + 1);
    const seen = new Set();
    const omit = [];
    const words = request.toUpperCase().split(/[^A-Z]+/);
    const project = key.split('-')[0];
    for (let i = 0; i < refs.length; i++) {
      const field = Object.getOwnPropertyDescriptor(refs, i);
      if (!field?.enumerable || !Object.hasOwn(field, 'value') || !plain(field.value, ['number', 'key'])) return source;
      const ref = field.value;
      if (!Number.isInteger(ref.number) || ref.number < 1 || ref.number > sections.length ||
          typeof ref.key !== 'string' || seen.has(ref.key)) return source;
      const { title, start, end } = sections[ref.number - 1];
      if (singleKey(title) !== ref.key) return source;
      const prefix = ref.key.split('-')[0];
      if (prefix !== project && words.includes(prefix)) return source;
      const from = offsets[start - 1], to = offsets[end] ?? source.length;
      const rest = (source.slice(0, from) + source.slice(to)).normalize('NFKC')
        .replace(/\s+/gu, ' ').replace(/ ?\p{Dash} ?/gu, '-').toUpperCase();
      if (rest.match(/(?<![A-Z])[A-Z]+-\d+/g)?.includes(ref.key)) return source;
      seen.add(ref.key);
      if (key !== ref.key) omit.push({ from, to });
    }
    if (!seen.has(key)) return source;
    let result = source;
    for (const { from, to } of omit.sort((a, b) => b.from - a.from)) {
      result = result.slice(0, from) + result.slice(to);
    }
    return result;
  } catch {
    return source;
  }
}
