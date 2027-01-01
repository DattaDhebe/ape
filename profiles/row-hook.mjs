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
a about according actual actuel actuelle adicional affiche afficher ai al almacenada almacenado
almacén alone an and answer aparece appears archivo are article artículo as asociada asociado
associated associé associée at attends au autre available avec besoin brut brute busca by campo
can cantidad ce cette champ check checking cherche chercher chiffres cifra code colonne column
columna combien comme como con conocer consulta consultar consulte consulter contained contains
contenu copia copie copier copy correspond correspondant correspondante corresponde
corresponding could count cuanto current currently cuál cuántas cuántos código côté d da dame
dans data dato de del des desde devuelve devuélveme dime dire directamente directly dis
disponible disponibles do does donne donner donnée du dígitos dímelo el elle else emplacement en
encuentra enter entrada entrega entry entrée es escribe est está et exact exacta exacte exactly
exacto extract extrae extraer extraire extrais favor fetch fichero fichier field figura figure
fila file find for form found fournir fournis from get give has have hay how i id identifiant
identificador identifier il imprime in indica indicada indicado indicate indique indiquer
indiqué indiquée inscrit inscrite inventaire inventario inventory is it item its itself j je
just juste l la le lee left les ligne line lire lis lista listed literal livre locate look
looking ma many marcada marcado matching me merci mes moi mon montre montrer muestra muéstrame
más nada name named necesito need needed nom nombre nothing now number número objet obtener
obtenir obtén of on one only original output par para part paste peux plain plaît please podrías
por pour pourrait pourriez pouvez print product producto produit provide précise préciser puedes
pásame quantity quantité que quedan quel quelle quiero qué raw rayon read reading rechercher
record referencia registro remaining renvoie reply report respond responde response respuesta
restantes restants reste result resultado retourne retrieve return rien right row référence
répond réponds réponse s sa saber savoir say se see segun según selon send seul seule seulement
shelf should show shown shows simply single sku solamente solo son sont stock stored supply sur
sólo t table tableau tal te tel tell text texto that the there this tiene to total trae trouve
trouver tu ubicación un una une unidades uniquement unité unités up us usa usando use using
utilise valeur valor value vez voir vous vérifie vérifier want we what where which with would
written y you your zone à écris élément únicamente
`.trim().split(/\s+/u));

export function select(prompt, config) {
  if (!allowed(config) || typeof prompt !== 'string' || prompt.length > 380 ||
      !/^[\p{Script=Latin}0-9 .,?¿:'’\x60-]+$/u.test(prompt) ||
      /(?:^|\s)['’]|['’](?:\s|$)|\.\.|\x60\x60/.test(prompt)) return null;
  const ids = prompt.match(/[A-Z]{1,6}-[0-9]{1,9}/g);
  if (ids?.length !== 1) return null;
  const exact = [config.file, ids[0], ...config.fields, config.key];
  const clean = prompt.replace(/\x60([^\x60]+)\x60/g, (token, v) => exact.includes(v) ? v : token);
  if (/\x60|(?:[^lLdDsSjJ]|^)['’]/.test(clean)) return null;
  const parts = clean.replaceAll(config.file, ' FILE ').replaceAll(ids[0], ' RECORD ');
  // Delimiting the literal tokens prevents matching part of another path or ID.
  for (const name of [config.file, ids[0]]) {
    const pos = clean.indexOf(name);
    if (pos < 0 || pos && !/[ ,:¿]/.test(clean[pos - 1]) ||
        !/^(?:$|[ ,:?]|\.(?: |$))/.test(clean.slice(pos + name.length))) return null;
  }
  if (/[0-9]|--/.test(parts)) return null;
  const tokens = parts.split(/[ .,?¿:'’-]+/).filter(Boolean);
  if (tokens.some((t, i) => t === config.key && tokens[i + 1] !== 'RECORD')) return null;
  const hits = [...new Set(tokens.filter(t => config.fields.includes(t)))];
  if (hits.length !== 1 || tokens.filter(t => t === 'FILE').length !== 1 ||
      tokens.filter(t => t === 'RECORD').length !== 1 || tokens.length > 48 ||
      tokens.some(t => !['FILE', 'RECORD', config.key, hits[0]].includes(t) && !words.has(t.toLowerCase()))) return null;
  const ordinary = tokens.filter(t => !['FILE', 'RECORD', config.key, hits[0]].includes(t)).map(t => t.toLowerCase());
  // A second object, even the ID itself, could be another requested value.
  if (/\b(?:and|et|y)\b(?! +(return|output|print|give|show|reply|respond|answer|renvoie|donne|réponds|affiche|devuelve|muestra|dame|responde|nothing else|nada más|rien d.autre)\b)/i.test(parts) ||
      /\b(?:and|et|y)\b.*\bsku\b/i.test(parts)) return null;
  if (!ordinary.some(t => /^(?:what|which|find|get|give|show|tell|retrieve|return|output|print|reply|answer|look|need|want|read|how|where|check|extract|provide|fetch|copy|quel|quelle|combien|donne|renvoie|affiche|trouve|indique|cherche|extrais|réponds|retourne|montre|précise|écris|dis|peux|pouvez|cuál|qué|dame|da|devuelve|muestra|indica|dime|busca|extrae|responde|devuélveme|pásame|necesito|quiero|cuántas|cuántos|escribe|imprime|muéstrame|obtén)$/.test(t))) return null;
  return { id: ids[0], field: hits[0] };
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
