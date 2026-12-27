// Recognize a complete question and one pasted, flat JSON object. The
// query grammar never sees the values. No file access or inferred aliases.
const invalid = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u;
const field = /^[\p{L}_][\p{L}\p{M}\p{N}_-]{0,63}$/u;
const meta = /^(?:__proto__|prototype|constructor|keys?|values?|fields?|properties|all|both|everything|anything|nothing|each|either|it|them|this|that|these|those|some|none|todos?|todas?|ambos|ambas|esto|eso|nada|tout|tous|toutes?|rien|ceci|cela|json|names|only|just|as|and|or|the|not|format|solo|claves?|valores?|campos?|y|o|en|clés?|valeurs?|champs?|et|ou|uniquement|seulement)$/iu;

// Keep the original value token, including the spelling of large integers,
// minus zero, exponents, escaped strings and null. Reject duplicate keys.
function members(source) {
  let root;
  try { root = JSON.parse(source); } catch { return null; }
  const pair = /[ \t\r\n]*("(?:[^"\\]|\\.)*")[ \t\r\n]*:[ \t\r\n]*("(?:[^"\\]|\\.)*"|true|false|null|-?\d+(?:\.\d+)?(?:[Ee][-+]?\d+)?)[ \t\r\n]*([,}])/y;
  const values = new Map(), seen = new Set();
  pair.lastIndex = 1;
  while (pair.lastIndex < source.length) {
    const row = pair.exec(source);
    if (!row) return null;
    const key = JSON.parse(row[1]);
    const id = key.normalize('NFC').toLowerCase();
    if (!field.test(key) || invalid.test(key) || !Object.hasOwn(root, key) || seen.has(id) || values.size >= 128 ||
        /^(?:__proto__|constructor|prototype)$/i.test(key)) return null;
    const value = root[key];
    if (typeof value === 'string' && invalid.test(value) ||
        typeof value === 'number' && !Number.isFinite(value)) return null;
    seen.add(id);
    values.set(key, row[2]);
    if (row[3] === '}') break;
  }
  return pair.lastIndex === source.length && values.size === Object.keys(root).length ? values : null;
}

function split(request) {
  if (typeof request !== 'string' || request.length > 24000 || invalid.test(request)) return null;
  const first = request.indexOf('{'), last = request.lastIndexOf('}');
  if (first < 0 || last <= first) return null;
  const data = request.slice(first, last + 1);
  let before = request.slice(0, first).trim(), after = request.slice(last + 1).trim();
  const fence = /(?:^|\s)(\x60{3}|~~~)(?:json)?$/i.exec(before);
  if (fence) {
    if (!after.startsWith(fence[1]) || !/^(?:\s|$)/.test(after.slice(3))) return null;
    before = before.slice(0, fence.index).trim();
    after = after.slice(3).trim();
  }
  before = before.replace(/(?:^|(?<=[.!?])\s+|[\r\n])(?:input|source|data|datos|entrada|données|entrée|json)\s*:$/iu, '').trim();
  if (!before && after.startsWith('. ')) after = after.slice(2).trim();
  if (!!before === !!after) return null;
  const q = (before || after).replace(/\s+/gu, ' ').replace(/[.:!?]$/u, '').trim();
  if (!q || q.length > 420 || !/\bjson\b/i.test(q)) return null;
  return { q, data };
}

const grammars = [
  {
    language: 'en', join: 'and',
    origin: /^(?:from|using|given|in) (?:the |this )?(?:(?:following|provided|pasted|below) )?(?:json(?: (?:object|record|data))?|object|record)(?: below)?,? /i,
    verb: /^(?:(?:can|could|would) you |i (?:need|want) you to )?(?:please,? )?(?:return|extract|copy|keep|give me|show me|pull out|send me|output|reply with|respond with|i need|i want) (?:only |just )?/i,
    container: /^(?:(?:a|one|a single) )?(?:valid |raw |plain )?json(?: object)? (?:with|containing|including) (?:only |just |exactly )?/i,
    suffix: /(?:[.,] | )(?:(?:return|send|give me|output|reply with|respond with) (?:them |it )?)?(?:only |just )?(?:as |in )?(?:a |one |a single )?(?:raw |plain |valid )?json(?: object)?(?: only)?$/i,
    noun: /^(?:the )?(?:following )?(?:fields named|fields|properties|values of)[:,]? /i,
    trailing: / (?:from|in|of) (?:the |this )?(?:following |provided |pasted )?(?:json(?: (?:object|record|data))?|record|object)(?: below)?$/i,
    unchanged: /(?:[.,] | )(?:nothing else|no extra text|no other text|no markdown|no explanation|without changing (?:the |their )?(?:names|types|values)|(?:keep|preserve|use) (?:the |their )?original (?:names|types|values|field names|keys)(?: and (?:types|values))?)$/i,
  },
  {
    language: 'es', join: 'y',
    origin: /^(?:(?:de|en|con) (?:este |el |este objeto |el objeto )?|del (?:objeto )?)(?:siguiente )?json(?: de abajo)?,? /iu,
    verb: /^(?:¿?puedes |por favor,? )?(?:devuelve|devuélveme|dame|extrae|extraer|devolver|dame de vuelta|copia|conserva|muestra|muéstrame|responde con|necesito|quiero) (?:solo |sólo |únicamente |solamente )?/iu,
    container: /^(?:un |un único )?(?:objeto )?json (?:con|que contenga) (?:solo |sólo |únicamente |solamente )?/iu,
    suffix: /(?:[.,] | )(?:(?:devuelve|entrega|responde|devuélvelo|devuélvelos) )?(?:solo |sólo |únicamente )?(?:como |en |en formato )?(?:un )?(?:objeto )?json(?: válido)?$/iu,
    noun: /^(?:los )?(?:siguientes )?(?:campos|valores de)[:,]? /iu,
    trailing: / (?:de este|del|de|en este|en el) (?:siguiente )?(?:objeto )?json$/iu,
    unchanged: /(?:[.,] | )(?:nada más|sin texto adicional|sin explicación|sin markdown|sin cambiar (?:los )?(?:nombres|tipos|valores)|(?:mantén|conserva|respeta) (?:los )?(?:nombres|tipos|valores)(?: y (?:tipos|valores))? originales)$/iu,
  },
  {
    language: 'fr', join: 'et',
    origin: /^(?:depuis|dans|avec|à partir de|de|du) (?:ce |cet |l['’]|le )?(?:objet )?json(?: suivant| ci-dessous| fourni)?,? /iu,
    verb: /^(?:peux-tu |merci de )?(?:renvoie|renvoyer|retourne|retourner|donne-moi|donne|extrais|extraire|garde|conserve|affiche|réponds avec|je veux) (?:seulement |uniquement |juste )?/iu,
    container: /^(?:un |un seul )?(?:objet )?json (?:avec|contenant|qui contient) (?:seulement |uniquement |juste )?/iu,
    suffix: /(?:[.,] | )(?:(?:renvoie|retourne|réponds) )?(?:seulement |uniquement )?(?:au format |en |dans |sous forme d['’]|sous forme de )?(?:un |un seul )?(?:objet )?json(?: uniquement| seulement)?$/iu,
    noun: /^(?:les )?(?:champs(?: suivants)?|valeurs de)[:,]? /iu,
    trailing: / (?:de ce|de cet|du|dans ce|dans cet) (?:objet )?json(?: suivant| ci-dessous| fourni)?$/iu,
    unchanged: /(?:[.,] | )(?:rien d['’]autre|sans (?:autre texte|texte supplémentaire|commentaire|explication|markdown)|sans changer les (?:noms|types|valeurs)|(?:garde|conserve) les (?:noms|types|valeurs)(?: et les (?:types|valeurs))? (?:d['’]origine|originaux))$/iu,
  },
];

function parse(q, grammar) {
  const { origin, verb, container, suffix, trailing, noun, unchanged, join } = grammar;
  let text = q.replace(origin, '');
  if (!verb.test(text)) return null;
  text = text.replace(verb, '').replace(unchanged, '');
  if (!suffix.test(text) || container.test(text)) text = text.replace(trailing, '');
  if (container.test(text)) text = text.replace(container, '');
  else if (suffix.test(text)) text = text.replace(suffix, '');
  else return null;
  text = text.replace(trailing, '').replace(noun, '').trim();
  const parts = text.split(new RegExp(', *(?:' + join + ' )?| ' + join + ' ', 'iu'));
  if (!parts.length || parts.length > 12) return null;
  const keys = [];
  for (const part of parts) {
    const quoted = /^(["'\x60])(.+)\1$|^“(.+)”$|^« *(.+?) *»$/u.exec(part);
    const key = quoted ? quoted[2] ?? quoted[3] ?? quoted[4] : part;
    if (!field.test(key) || !quoted && meta.test(key) || keys.includes(key)) return null;
    keys.push(key);
  }
  return keys;
}

// Only the names in an explicit full match can select output. The keys
// are case-sensitive and the returned object keeps the requested order.
export function projected(request) {
  const input = split(request);
  if (!input) return null;
  const hits = grammars.flatMap(g => {
    const keys = parse(input.q, g);
    return keys ? [{ keys, language: g.language }] : [];
  });
  if (hits.length !== 1) return null;
  const { keys, language } = hits[0];
  const values = members(input.data);
  if (!values || keys.some(k => !values.has(k))) return null;
  const text = '{' + keys.map(k => JSON.stringify(k) + ':' + values.get(k)).join(',') + '}';
  return { text, language };
}
