// Experimental, read-only local adapter. The host approves whole public
// documents independently. A request can select one and cannot add paths.
import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { validInventory } from './approved-files.mjs';
import { selectSource, loadSource, withSource } from './source-context.mjs';

const edits = [
  /\b(?:code|patch|fix|correct|implement|edit|debug|repair|refactor|modify|update|overwrite|move|create|replace|rename|remove|delete|append|insert|commit|save|change|write to|test|execute|shell|function|script|run)\b/,
  /\b(?:codigo|cambia\w*|corrig\w*|corrij\w*|actualiza\w*|edita\w*|escribe en|guard\w*|reempla\w*|sustitu\w*|insert\w*|elimina\w*|anad\w*|agreg\w*|crea\w*|ejecut\w*|funcion|programa\w*|modific\w*|borra\w*|arregla\w*|repar\w*)\b/,
  /\b(?:repar\w*|corrig\w*|rectifi\w*|modifi\w*|mets? a jour|chang\w*|implement\w*|supprim\w*|effac\w*|deplac\w*|cre[e-z]*|remplac\w*|ajout\w*|edite\w*|enregistr\w*|renomm\w*|ecris dans|execut\w*|fonction)\b/,
];
const decline = [
  /\b(?:if|when|after|unless|wait|only (?:the|use) (?:first|last)|except|provided|before|until|once|later|not|no|never|without|don['’]t|can['’]t|hold|ask|confirmation|confirm|approval|first|last|previous|prior|old|older|next|revision|yesterday|today at|tomorrow|permission|truncat\w*|approv\w*|may i|whether|future|typo|spell\w*|formatting|address|folder|directory|path|filename|file name|prompt|template|instruction\w*|translat\w*|quoted|phrase|literal|explain|message itself|draft of|snippet|part of|quote\w*|excerpt|section|title|head\w*|line\w*|paragraph|bytes?|page\w*|characters?|size|metadata|exists?|name of|wording|timestamp|pretend|imagine|explain how|example|syntax|sample|simulate|compare|instead|elsewhere|copy of|ignore|stop|cancel|diff|history|staged|branch|version|git|link|url|remote|secret\w*|private|sensitive|password)\b/,
  /\b(?:si|sin|cuando|antes|despues|hasta|salvo|aplaza\w*|autoriza\w*|esper\w*|luego|todavia|quizas|permiso|confirma\w*|manana|mas tarde|anterior\w*|antigu\w*|ayer|rama|historial|privad\w*|nombre del|tamano|metadatos|existe|primer\w*|ultim\w*|linea\w*|parrafo\w*|seccion|pagina|encabezado|fragmento|ejemplo|simula\w*|imagina\w*|tradu\w*|instruccion\w*|plantilla|compara\w*)\b/,
  /\b(?:ne|n'|pas|sans|quand|si|sauf|avant|apres|ensuite|demain|plus tard|attend\w*|accord|une fois|seulement quand|confirme\w*|autorisa\w*|approbation|ancienne?|precedent\w*|hier|branche|historique|taille|metadonnees|existe|nom de|premier\w*|dernier\w*|ligne\w*|paragraphe\w*|titre|extrait|passage|exemple|simule\w*|imagine\w*|tradu\w*|modele|citation|compare\w*)\b/,
];
const requestStart = /^(?:(?:please|can you|could you|would you|por favor|puedes|peux-tu|pourriez-vous|merci de)\s*,?\s*)?(?:read|open|from|based on|according to|using|use|in|extract|summari[sz]e|look (?:at|in)|consult|classify|route|categorize|draft|write|lee|abre|consulta|usa|utiliza|segun|a partir de|de acuerdo con|extrae|resume|clasifica|redacta|en|del|con|lis|lisez|ouvre\w*|consulte\w*|utilise\w*|selon|d'apres|dans|extrais|resume\w*|classe\w*|redige\w*)\b/;

export function selectDocument(request, allowed) {
  if (typeof request !== 'string' || !validInventory(allowed) || request.length > 2048 ||
      allowed.some(p => !/\.(?:txt|md)$/.test(p)) ||
      /[^\p{Script=Latin}\p{M}0-9.,:?¿¡!()'’_\x60/\- %]/u.test(request) ||
      /(?:^|\s)['’]|['’](?:\s|$)|\x60{2}/u.test(request)) return null;
  const path = selectSource(request, allowed);
  if (!path || request.split(path).length !== 2) return null;
  const [before, after] = request.split(path);
  if (!/\s\x60?$/.test(before) || !/^\x60?(?:$|[\s,!?]|[.:](?:\s|$))/.test(after) ||
      before.endsWith('\x60') !== after.startsWith('\x60')) return null;
  const norm = (before.replace(/\x60$/, '') + '|' + after.replace(/^\x60/, '')).normalize('NFD')
    .replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase().replace(/\s+/g, ' ').trim().replace(/^¿/, '');
  if (norm.includes('\x60') || !requestStart.test(norm) || [...edits, ...decline].some(re => re.test(norm))) return null;
  // A path used as an output name, a hypothetical, or a quoted task
  // is not a request for the current document. Require a source phrase.
  const lead = norm.slice(0, norm.indexOf('|')).trimEnd();
  if (!/(?:^| )(?:read|open|using|use|from|based on|according to|summari[sz]e|look at|in|consult|lee|abre|consulta|usa|utiliza|segun|a partir de|de acuerdo con|resume|en|de|del|con|lis|lisez|ouvre[sz]?|consulte[sz]?|utilise[sz]?|selon|d'apres|dans|resume[sz]?)(?: (?:the file|el archivo|el fichero|le fichier))?$/.test(lead)) return null;
  return path;
}

// The inventory is pinned by the owner, including a digest of every
// permitted file. Load only a selected public text, never crawl the repo.
export async function documentTurn(root, request, approvals) {
  try {
    if (!approvals || types.isProxy(approvals) || Object.getPrototypeOf(approvals) !== Object.prototype) return null;
    const allowed = Object.keys(approvals);
    const path = selectDocument(request, allowed);
    if (!path || allowed.some(p => {
      const data = Object.getOwnPropertyDescriptor(approvals, p)?.value;
      return typeof data !== 'string' || !/^[0-9a-f]{64}$/.test(data);
    })) return null;
    const expected = approvals[path];
    const source = await loadSource(root, request, allowed);
    if (!source || source.path !== path ||
        createHash('sha256').update(source.text).digest('hex') !== expected) return null;
    return Object.freeze({ bytes: Buffer.byteLength(source.text),
      apply: (agent, packet) => withSource(agent, packet, request, source) });
  } catch {
    return null;
  }
}
