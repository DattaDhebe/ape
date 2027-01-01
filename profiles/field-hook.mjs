// Standalone UserPromptSubmit hook. The installer grants read access only
// to this file and one reviewed public table. No model call or prompt log.
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const marker = 'Public record data (literal): ';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const code = /^[A-Z]{1,6}-[0-9]{1,9}$/;
const column = /^[a-z]{2,20}$/;
const excluded = /secret|pass|auth|private|token|key|login|credential|session|password|constructor|prototype/i;

export function allowed(config) {
  const { file, key, fields } = config ?? {};
  return typeof file === 'string' && /^[a-z]{2,32}\.json$/.test(file) &&
    !/^(?:con|prn|aux|nul|package|tsconfig|settings)\./.test(file) && !excluded.test(file) &&
    Array.isArray(fields) && fields.length > 0 && fields.length <= 12 &&
    [key, ...fields].every(k => typeof k === 'string' && column.test(k) && !excluded.test(k)) &&
    new Set([key, ...fields]).size === fields.length + 1;
}

// Require an exact serialization round trip. Duplicate columns and alternate
// spellings of numeric values must never be silently coerced.
function table(bytes, config) {
  if (!allowed(config) || !Buffer.isBuffer(bytes) || bytes.length > 65536 || !isUtf8(bytes)) return null;
  const text = bytes.toString('utf8').replaceAll('\r\n', '\n').replace(/\n$/, '');
  let records;
  try { records = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(records) || !records.length || records.length > 500 ||
      (JSON.stringify(records, null, 2) !== text && JSON.stringify(records) !== text)) return null;
  const { key, fields } = config, index = new Map();
  for (const row of records) {
    if (!row || Array.isArray(row) || typeof row !== 'object' ||
        Object.keys(row).length !== 1 + fields.length || !Object.hasOwn(row, key) ||
        typeof row[key] !== 'string' || !code.test(row[key]) || index.has(row[key])) return null;
    for (const name of fields) {
      if (!Object.hasOwn(row, name)) return null;
      const v = row[name];
      if (!(typeof v === 'string' && code.test(v)) &&
          !(Number.isSafeInteger(v) && v >= 0 && v <= 999999999)) return null;
    }
    index.set(row[key], row);
  }
  return index;
}

export function approve(bytes, config) {
  return table(bytes, config) ? digest(bytes) : null;
}

// Allow familiar ways of asking for one field. There is no free text slot.
// Require an explicit source, ID and field before opening the public file.
const words = new Set(`
a about according actual actualisé actuel actuelle adicional afficher ai aide al albarán
aller allée allí almacena almacenada almacenado almacén alone an and aparece apparaît appears
appreciate apunta apuntada apuntado aquí archivo are area article articles artículo artículos
as asignada asignado asignaron asociada asociado assigned associated associé associée así at
attends au available avec avoir bac batch bay bon booking bordereau box boxes bring brut
brute buscando buscar busco by caisse caisses caja cajas called camión campo can cantidad
carga cargaison cargamento cargando case casilla ce cette champ chargement checking chercher
cherches cherchez chiffre chiffres cifra cifras clipboard code colonne column columna
colócalo comes commande comme como compte con confirm confirma confirmar confirme confirmer
conocer consultando consultar consulte consulter consulto contained contains conteneur
contenu contiene contient copialo copiar copier copio cordialement correspond correspondant
correspondante corresponde corresponding could count crates cuanto cuenta current currently
código cópialo côté d da dans dash dashes data dato de decir deja del delivery des desde desk
despacho destinataire details devolver devolverme digit digits dire directamente directly
dispatch dispatches disponible disponibles dit do dock documented does donde donner donnée
données double du duquel départ dépôt détail détails dígame dígitos el elle else emplacement
en encontrado encuentra enregistré enregistrée enter entrada entradas entrega entregar
entrepôt entrepôts entry entrée enviando envíame envío envíos es escrita escrito est estoy
está et etiqueta etiquetas exact exacta exactas exacte exactement exactly exactness exacto
exactos expediciones expedición expédier expédition expéditions extraer extraire extrait
extráeme favor ficha fiche fichero fichier field figura figurando figure fila file fill
filling for form found fourni fournir from getting given got gracias guardada guardado guion
guión guía has have hay heading here hoja hyphen i id identifiant identificador identifier il
ils immédiatement in including indicada indicado indicados indicate indiquer indiqué indiquée
info información informas information informe inscrit inscrite inventaire inventario
inventory is it item its itself j je just juste l la label latest le leer left les leyendo
ligne lignes line list lista liste listed literal livraison livre llamando lleva load loading
location log logistics logistique looking lookup lot lote m ma manifest manifiesto manque
manquent many marcada marcado marchandise marqué marquée matching me mercancía merci mes
mirando mirar miras mismo moi mon montrer muelle mándame más nada name named needed nom
nombre nombres note nothing now number numeric numéro numéros número objet obtenir of on one
only orden order ordre original package packing paperwork paquet par para parcel part pasillo
pedido pick picking pido place plain plan plaît please pls podrías por porfavor position
poste pour pourrait precisa prepara preparación preparando preparing preserve preserving
printed printout product producto produit préciser précises précision préparant préparation
prépare préparer présent présente puedes puedo put qu quai quantity quantité quanto que queda
quedan query quick quisiera rangée rapport raw rayon reading rechercher recopiant recopier
record recorded records reference referencia regarde registrada registrado registro registros
relevé remaining remesa renseigné renseignée renvoyé reporting request respond response
respuesta restantes restants reste result resultado retrieving retrouve revisando rien right
route row ruta référence répond réponse résultat s sa saber saca sacar saisi sale salida
salidas savoir says se see segun según selon seul seule seulement sheet shelf shipment
shipments shipping should shown shows simplemente simply single site sku solamente solo son
sont sous status stock stockage stocké stockée storage stored suis supply sur svp sólo t ta
table tableau tal te team tel telle tengo text texto textualmente thank thanks that the there
this ticket tiene time to today total tournée tout trabajando transport trato travail trouver
trouvé truck tu turno tâche ubicación un una une unidades uniquement units unité unités up us
usa usando usar use using utilise vais valeur valor value ver verbatim verificando verificar
veuillez vez viene voir votre vous voy vérifier vérifierais warehouse we will with work
working would written y you your zona zone à écrit écrite élément étiquetage étiquette
étiquettes únicamente
`.trim().split(/\s+/u));

// A short request needs three unambiguous anchors plus an affirmative
// lookup or literal-output request. Recognize only known phrasing. Preserve
// the original text byte for byte in the client, even on a match.
const verbs = new Set((
  'which what where how look show find get give want need tell read check copy provide return reply answer ' +
  'fetch paste extract locate output print retrieve pull report send say write ' +
  'qué cuál cual dónde cuánto cuánta cuántos cuántas cuantos cuantas dame dime dímelo decirme ' +
  'muestra muéstrame indica indícame busca extrae necesito quiero lee devuelve devuélveme pásame ' +
  'escribe responde imprime copia consulta revisa mira falta obtén obtener trae señala ' +
  'quel quelle combien où donne donnez peux pouvez pourriez montre montrez indique affiche affichez ' +
  'trouve extrais retourne précise écris dis dites renvoie renvoyez réponds répondez copie recopie recopiez ' +
  'vérifie relève relevez veux voudrais besoin cherche recherche faut lis lire lisez fournis fournissez'
).split(' '));

// Formatting restrictions may contain a negative. Strip only the specific
// harmless phrase from the matching copy, before rejecting other negatives.
const format = /(?:^|[ ,.:?])(?:(?:no|without) (?:extra |additional |other |any )?(?:words|quotes|punctuation|text|explanation|formatting|commentary|comments|prefix|label|units|markdown)|(?:sin|ningún) (?:ninguna? |más |otra? )?(?:texto(?: adicional| extra)?|explicación|comentarios?|comillas|etiqueta|formato|prefijo|unidades|punto|palabras|añadir nada)|sans (?:autre |aucun |aucune |les |les? |plus de )?(?:texte(?: supplémentaire)?|explication|guillemets|commentaires?|ponctuation|mot|préfixe|unité|unités|phrase|étiquette|rien ajouter))(?=$|[ ,.:?])/giu;
const refuses = new Set(('no never not stop without avoid neither nor unless if except until instead ignore example ' +
  'later before after previous next another either or both between similar plus more than change convert ' +
  'doit pas ne jamais sans ni ou sauf si avant après plus autre exemple plutôt modifier change remplacer ' +
  'nunca jamás tampoco sin antes después ni salvo otro otra menos o u ejemplo cambiar modificar quitar').split(' '));
const quotePair = /(?:\x60([^\x60]+)\x60|"([^"]+)"|“([^”]+)”|«\s*([^»]+?)\s*»|(?:^|(?<=\s))'([^']+)')/gu;
const boundary = /[ ,.:?¿!¡;’'\-]+/u;

export function select(prompt, config) {
  if (!allowed(config) || typeof prompt !== 'string' || !prompt || prompt.length > 420 ||
      [config.key, ...config.fields].some(name => refuses.has(name) || verbs.has(name))) return null;
  const ids = prompt.match(/[A-Z]{1,6}-[0-9]{1,9}/g);
  if (ids?.length !== 1) return null;
  const [id] = ids, { file, fields, key } = config;
  const literal = [id, file, key, ...fields];
  const dequoted = prompt.replace(quotePair, (match, ...args) => {
    const value = args.slice(0, 5).find(v => v !== undefined);
    return literal.includes(value) ? value : match;
  });
  if (!/^[\p{Script=Latin}0-9 .,?¿!¡:;’'\-]+$/u.test(dequoted) || /\.\.|--/.test(dequoted)) return null;
  // Check both boundaries of each literal before removing it from the
  // vocabulary scan. Substrings of other paths and keys are never eligible.
  let text = dequoted;
  for (const name of [file, id]) {
    const i = text.indexOf(name);
    if (i < 0 || i !== text.lastIndexOf(name) ||
        i && !/[ ,:;¿¡]/.test(text[i - 1]) ||
        !/^(?:$|[ ,:;?!]|\.(?: |$))/.test(text.slice(i + name.length))) return null;
    text = text.replace(name, name === file ? ' @ ' : ' # ');
  }
  if (/[0-9]|(?:^|[^lLdDsSjJtTiIuU])['’]|['’](?:$|\s)/.test(text)) return null;
  const raw = text.split(boundary);
  const hits = [...new Set(raw.filter(w => fields.includes(w)))];
  if (hits.length !== 1 || raw.some(w => fields.includes(w.toLowerCase()) && w !== hits[0])) return null;
  const [field] = hits;
  const normalized = text.replace(format, ' ').replace(/\brien d['’]autre\b/giu, 'rien')
    .replace(/\s+/g, ' ').trim();
  const tokens = normalized.split(boundary).filter(Boolean);
  if (!tokens.includes(field) || tokens.length > 60 || !tokens.includes('@') || !tokens.includes('#')) return null;
  let lookup = false;
  for (const [i, word] of tokens.entries()) {
    if (word === '@' || word === '#' || word === field) continue;
    const w = word.toLowerCase();
    if (w === key) {
      if (tokens[i + 1] !== '#') return null;
      continue;
    }
    if (refuses.has(w) || !words.has(w) && !verbs.has(w)) return null;
    if (['and', 'et', 'y'].includes(w)) {
      const next = tokens[i + 1]?.toLowerCase();
      if (!verbs.has(next) && !['nothing', 'nada', 'rien'].includes(next)) return null;
    }
    if (verbs.has(w)) lookup = true;
  }
  if (!lookup) return null;
  return { id, field };
}

export function context(prompt, config, load) {
  const pick = select(prompt, config);
  if (!pick) return null;
  try {
    const bytes = load();
    if (!Buffer.isBuffer(bytes) || digest(bytes) !== config.digest) return null;
    const row = table(bytes, config)?.get(pick.id);
    if (!row) return null;
    const data = { [config.key]: pick.id, [pick.field]: row[pick.field] };
    return marker + config.file + ' ' + JSON.stringify(data);
  } catch { return null; }
}

function read(path) {
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n || before.size > 65536n) return null;
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n || stat.dev !== before.dev || stat.ino !== before.ino ||
        stat.size !== before.size) return null;
    const bytes = readFileSync(fd);
    return BigInt(bytes.length) === stat.size ? bytes : null;
  } finally { closeSync(fd); }
}

async function main() {
  if (process.argv.length !== 6) return;
  const [, , file, key, names, digest] = process.argv;
  const config = { file, key, fields: names.split(','), digest };
  const root = dirname(fileURLToPath(import.meta.url));
  if (!allowed(config) || !/^[a-f0-9]{64}$/.test(digest) || relative(root, process.cwd())) return;
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    if ((size += chunk.length) > 65536) return;
    chunks.push(chunk);
  }
  const input = Buffer.concat(chunks);
  if (!isUtf8(input)) return;
  const event = JSON.parse(input.toString('utf8'));
  if (event?.hook_event_name !== 'UserPromptSubmit' || typeof event.cwd !== 'string' ||
      relative(root, event.cwd)) return;
  const additionalContext = context(event.prompt, config, () => read(join(root, file)));
  if (additionalContext) process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext },
  }) + '\n');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(); } catch { /* Keep the original request. */ }
}
