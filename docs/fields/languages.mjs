import { copyFields, parseFields } from './lookup.mjs';

// These grammars are local selectors only. A miss must go to the client
// unchanged. Never translate a requested field, a selector or a file name.
const file = /(?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9_-]*\.json/g;
const reserved = /^(?:si|y|e|o|una?|el|la|las|los|en|que|de|del|con|sin|otro|no|ni|sino|salvo|excepto|menos|todos?|todo|campos?|claves?|solo|nada|primero|ultimo|filas?|columnas?|registros?|et|ou|sauf|seulement|hors|mais|tous?|tout|pas|les?|avec|sans|du|des|ne|autres?|sinon|champs?|noms|lignes?|colonnes?|premier|dernier|enregistrements?)$/i;
const ident = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const literal = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/;
const pairs = new Map([['"', '"'], ["'", "'"], ['\x60', '\x60'], ['「', '」'], ['“', '”'], ['«', '»']]);
function atom(value, pattern) {
  if (pattern.test(value)) return { name: value, quoted: false };
  if (!pairs.has(value[0]) || pairs.get(value[0]) !== value.at(-1)) return null;
  const name = value.slice(1, -1);
  return pattern.test(name) ? { name, quoted: true } : null;
}

function select(path, text, join, where) {
  const groups = text.trim().split(join);
  if (groups.length > 2 || groups[1]?.includes(',')) return null;
  const list = groups.flatMap(part => part.split(/ *, */)).map(x => atom(x, ident));
  if (!list.length || list.some(x => !x || reserved.test(x.name))) return null;
  let condition = '';
  if (where) {
    const key = atom(where[0], ident), value = atom(where[1], literal);
    if (!key || !value || reserved.test(key.name) || (!value.quoted && reserved.test(value.name))) return null;
    condition = ' where ' + key.name + '=' + (value.quoted ? '"' + value.name + '"' : value.name);
  }
  // Use the same exact-key validator and typed, duplicate-safe reader as
  // the original CLI. Recheck the parse so no words can become operators.
  const query = 'From ' + path + ', return ' + list.map(k => k.name).join(', ') + condition + ' as JSON';
  const parsed = parseFields(query);
  if (!parsed || parsed.path !== path || parsed.keys.length !== list.length ||
      !list.every((v, i) => v.name === parsed.keys[i]) || !!parsed.where !== !!where) return null;
  return query;
}

const spanish = {
  start: /^(?:de|en|del archivo|del fichero|desde|desde el archivo|en el archivo|en el fichero|usando|lee|consulta|abre|lee el archivo|consulta el archivo)$/i,
  inner: / (?:de|en|del archivo|del fichero|desde|en el archivo|en el fichero)$/i,
  verb: /^(?:(?:por favor,? )?(?:dame|devuelve|devuélveme|muestra|muéstrame|extrae|saca|quiero|necesito|entrega|indica|dime|genera|envía|envíame|responde con|puedes devolverme|puedes darme|puedes devolver|puedes mostrarme|puedes extraer|podrías darme|podrías devolver)(?: solo| solamente| únicamente| sólo)?) /i,
  head: /^(?:un )?(?:objeto )?json(?: plano)? (?:con|que contenga)(?: solo| únicamente| solamente| exactamente)? /i,
  end: /(?:,? (?:en|como|en formato) (?:un )?(?:objeto )?json(?: plano)?|[.,] (?:responde|devuelve el resultado) (?:solo )?en (?:formato )?json|[.,] solo json)(?: solamente| únicamente| solo)?$/i,
  fields: /^(?:(?:los |las )?(?:campos|claves|valores de|propiedades)|los valores de los campos) /i,
  prefix: /^(?:para |de )?(?:la (?:fila|entrada)|el (?:registro|objeto|elemento|producto)) (?:donde |con |cuyo |cuya )?([^,]+), (.+)$/i,
  suffix: /^(.*?) (?:del registro|para el registro|de la fila|para la fila|del objeto|del elemento|de la entrada|del producto|para|donde) (?:donde |con |cuyo |cuya )?(.+)$/i,
  condition: /^(\S+?) *(?:=|:| es | sea | es igual a | igual a | tiene el valor | ) *(\S+)$/i,
  join: /,? (?:y|e) /i,
};
const french = {
  start: /^(?:dans|dans le fichier|depuis|depuis le fichier|à partir de|à partir du fichier|du fichier|de|lis|lis le fichier|consulte|consulte le fichier|ouvre|ouvre le fichier)$/i,
  inner: / (?:de|du fichier|dans|dans le fichier|depuis|depuis le fichier|à partir de|à partir du fichier)$/i,
  verb: /^(?:(?:peux-tu |pouvez-vous )?(?:donne-moi|donne|donnez-moi|renvoie|renvoie-moi|renvoyez|renvoyer|me renvoyer|me donner|donner|extrais|extrayez|extraire|affiche|affiche-moi|afficher|retourne|retourne-moi|retournez|retourner|récupère|fournis|fournis-moi|je veux|je voudrais|je souhaite|réponds avec)(?: seulement| juste| uniquement)?) /i,
  head: /^(?:un |l['’])?(?:objet )?json (?:avec|contenant|qui contient)(?: uniquement| seulement| exactement)? /i,
  end: /(?:,? (?:en|au format|dans un|sous (?:la )?forme d['’]un|sous forme de) (?:un )?(?:objet )?json|[.,] (?:réponds|renvoie le résultat) (?:uniquement )?en (?:objet )?json|[.,] json uniquement)(?: seulement| uniquement)?$/i,
  fields: /^(?:les valeurs des champs|les valeurs de|(?:les )?(?:champs|clés|propriétés)) /i,
  prefix: /^(?:pour |de )?(?:la ligne|l['’](?:entrée|enregistrement|objet)|le produit) (?:où |avec |dont (?:le )?)?([^,]+), (.+)$/i,
  suffix: /^(.*?) (?:de la ligne|pour la ligne|de l['’](?:entrée|enregistrement|objet)|pour l['’](?:entrée|enregistrement|objet)|du produit|pour|où) (?:où |avec |dont (?:le )?)?(.+)$/i,
  condition: /^(\S+?) *(?:=|:| est | vaut | est égal à | égal à | ) *(\S+)$/i,
  join: /,? et /i,
};

function western(head, tail, path, g) {
  let q;
  if (g.start.test(head)) {
    if (!/^[,:.]? /.test(tail)) return null;
    q = tail.replace(/^[,:.]? /, '');
  } else if (g.inner.test(head) && (!tail || /^[ ,.]/.test(tail))) {
    q = head.replace(g.inner, '') + tail;
  } else return null;
  q = q.replace(/^¿/, '');
  let filter;
  const prefix = g.prefix.exec(q);
  if (prefix) {
    filter = prefix[1];
    q = prefix[2];
  }
  if (!g.verb.test(q)) return null;
  q = q.replace(g.verb, '');
  let json = false;
  if (g.head.test(q)) {
    json = true;
    q = q.replace(g.head, '');
  } else if (g.end.test(q)) {
    json = true;
    q = q.replace(g.end, '');
  }
  const suffix = g.suffix.exec(q);
  if (suffix) {
    if (filter) return null;
    q = suffix[1];
    filter = suffix[2];
  }
  if (!json) {
    if (!g.end.test(q)) return null;
    q = q.replace(g.end, '');
  }
  const where = filter && g.condition.exec(filter);
  if (filter && !where) return null;
  return select(path, q.replace(g.fields, ''), g.join, where && where.slice(1));
}

function japanese(head, tail, path) {
  if (head) return null;
  const start = /^ *(?:から|の中から|の|を読んで|を参照して|を見て|で) *、? */;
  const end = / *(?:だけ|のみ)? *を(?: *、)? *(?:1つの|一つの|単一の)? *JSON *(?:オブジェクト|形式|形式のオブジェクト)? *(?:で|として|にして|の形で) *(?:返して|返す|出力して|表示して|教えて|抽出して|ください|お願いします|出して|まとめて)(?:ください|下さい|もらえますか|くれますか|ほしいです)?$/i;
  if (!start.test(tail) || !end.test(tail)) return null;
  const q = tail.replace(start, '').replace(end, '');
  const row = /^([^ 、]+?) *(?:が|は|=|＝) *([^ 、]+?) *(?:の|である) *(?:行|レコード|要素|項目|データ|オブジェクト|商品) *(?:の|から|について) *、? *(.+)$/u.exec(q);
  return select(path, (row ? row[3] : q).replaceAll('、', ','), / *,? *と */, row && row.slice(1, 3));
}

export function localRequest(request) {
  if (typeof request !== 'string' || !request || request.length > 768) return null;
  if (parseFields(request)) return request;
  let text = request.replace(/\r?\n$/, '');
  if (/[\p{C}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u.test(text)) return null;
  text = text.trim().replace(/ +/g, ' ').replace(/^[¿]/, '').replace(/[.。?？]$/, '');
  const found = [...text.matchAll(file)];
  if (found.length !== 1) return null;
  const [{ 0: path, index }] = found;
  let head = text.slice(0, index), tail = text.slice(index + path.length);
  if (pairs.has(head.at(-1)) && pairs.get(head.at(-1)) === tail[0]) {
    head = head.slice(0, -1);
    tail = tail.slice(1);
  }
  if (head && !head.endsWith(' ')) return null;
  head = head.trimEnd();
  return western(head, tail, path, spanish) ?? western(head, tail, path, french) ?? japanese(head, tail, path);
}

export function localizedFields(request, text) {
  const q = localRequest(request);
  return q ? copyFields(q, text) : null;
}
