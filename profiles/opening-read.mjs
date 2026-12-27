import { firstRead } from './first-read.mjs';

// A leading directive may request access while a later condition describes
// the required result. Keep the complete original request for the agent.
// Only the selector looks at a clause, never the model or the tool.
const act = /^(?:(?:please|can you|could you|would you|por favor|puedes|peux-tu|pourriez-vous|merci de)\s*,?\s*)?(?:fix|repair|correct|update|modify|edit|read|open|use|using|from|based on|according to|look (?:at|in)|extract|apply|corrig\w*|corrij\w*|arregl\w*|repar\w*|modifica|actualiza|lee|abre|consulta|usa\w*|utiliza\w*|segun|a partir de|extrae|aplica\w*|rectifie\w*|modifie\w*|lis|lisez|ouvre\w*|consulte\w*|utilise\w*|selon|d'apres|applique\w*|dans|en appliquant|en utilisant|en utilisant les donnees de|in|en)\b/;
const defer = [
  /\b(?:hold|wait|until|once|later|tomorrow|permission|approval|approved|instead|actually|skip|avoid|cancel|not yet|no (?:read|access|tool|project|repository)|do not (?:open|read|look|inspect|load|access|use|run|touch)|don't (?:open|read|look|inspect|load|access|use|run|touch)|never|without (?:opening|reading|accessing|using)|only (?:if|when|after)|if (?:i |you |allowed|permitted|possible|authorized)|before (?:you )?(?:look|open|read|access)|ignore (?:the |this )?(?:file|request|instruction\w*|project|repo))\b/,
  /\b(?:aplaza\w*|esper\w*|hasta que|manana|solo (?:si|cuando|despues)|todavia|ahora no|autoriz\w*|permiso\w*|antes de (?:leer|abrir)|sin (?:leer|abrir|usar|consultar)|no (?:abras|leas|uses|consultes|toques|hagas|accedas)|nunca|attend\w*|plus tard (?:pour|avant|quand)|pas (?:encore|maintenant)|demain|avant (?:de lire|d'ouvrir)|seulement (?:si|quand)|une fois|sans (?:lire|ouvrir|utiliser|consulter)|ne (?:lis|lisez|consulte\w*|regarde\w*|charge\w*)|n'ouvre\w*|jamais|interdit|accord|approbation|autorisation)\b/,
  /\b(?:translate|template|quote\w*|prompt|instruction\w*|typo|wording|rephrase|filename|file name|literal|path|rewrite (?:this|the (?:task|message|request))|renam\w*|tradu\w*|plantilla|enunciado|instrucc\w*|ejemplo\w*|ruta|nombre del archivo|renom\w*|exemple\w*|reformule\w*|consigne\w*|citation|chemin|nom du fichier)\b/,
  /\b(?:git|branch|commit|tag|revision|version|remote|diff|staged|yesterday|line[s]? \d+|first \d+ (?:lines?|bytes?)|excerpt|snippet|metadata|file size|archivo anterior|rama|ayer|lineas?|fragmento\w*|metadatos|branche|hier|lignes?|extrait|ancienne|precedent\w*|secret\w*|private|privad\w*|prive\w*)\b/,
];

export function openingRead(request, host) {
  if (typeof request !== 'string' || request.length > 2048 ||
      /[\p{C}\p{Zl}\p{Zp}"«»“”<>\\$@#|;]|\x60{2}|https?:/iu.test(request)) return null;
  const names = [...request.matchAll(/(?:[\p{L}\d_.-]+\/)*[\p{L}\d_.-]+\.[a-z][a-z\d]{0,11}\b/giu)];
  if (names.length !== 1) return null;
  const [{ 0: path, index }] = names;
  const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").replace(/\s+/g, ' ').trim().toLowerCase();
  const full = norm(request);
  if (defer.some(r => r.test(full))) return null;
  const before = request.slice(0, index);
  const after = request.slice(index + path.length);
  const prefix = norm(before.split(/[.!?]\s+/).at(-1)).replace(/^¿/, '');
  if (!act.test(prefix) || /\b(?:if|unless|after|when|later|si|despues|apres|plus tard|quand)\b/.test(norm(before)) ||
      !/^\x60?(?:$|[\s,!?]|[.:](?:\s|$))/.test(after) ||
      before.endsWith('\x60') !== after.startsWith('\x60')) return null;
  const tail = norm(after.replace(/^\x60/, ''));
  if (/^[, ]*(?:if|unless|after|later|when|once|only|si|seulement|uniquement|quand|plus tard|despues|solo cuando)\b/.test(tail)) return null;
  // Use the original intent check except for a direct location phrase
  // such as “Dans public/info.txt, ...” or “En appliquant ...”.
  const clause = before + path + (after.startsWith('\x60') ? '\x60' : '');
  if (/^(?:dans|en appliquant|en utilisant|en|in)\b/.test(prefix)) {
    if (!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:txt|md|json|js)$/.test(path) || path.length > 160 ||
        !/\s\x60?$/.test(before) || !host || host.approved !== true || !Array.isArray(host.files) ||
        !/\b(?:read|find|fix|extract|use|return|write|give|devuelve|indica|escribe|dime|corrig\w*|retrouve|utilise\w*|donne\w*|repond\w*|redige\w*)\b/.test(tail)) return null;
    const matches = host.files.filter(f => typeof f?.path === 'string' && f.path.toLowerCase() === path.toLowerCase());
    const [entry] = matches;
    return matches.length === 1 && entry.path === path && entry.whole === true &&
      Number.isSafeInteger(entry.bytes) && entry.bytes > 0 && entry.bytes <= 4096 ? { path } : null;
  }
  return firstRead(clause, host);
}
