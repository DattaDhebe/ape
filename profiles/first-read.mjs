// Experimental host decision. Only a previously approved, complete, small
// file may be requested from the client's normal project read tool. The
// request can select an entry. It cannot authorize a path or supply a command.
const path = /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:txt|md|json|js)$/;
const token = /(?:[\p{L}\d_.-]+[\\/])*[\p{L}\d_.-]+\.[a-z][a-z\d]{0,11}\b/giu;
const decline = [
  /\b(?:if|unless|maybe|might|perhaps|later|tomorrow|first ask|ask me|after approval|wait|only after|before (?:you )?(?:open|read|inspect)|do not (?:open|read|look|inspect|load|access|use|run)|don't (?:open|read|look|inspect|load|access|use|run)|never|without (?:opening|reading|accessing|using)|not yet|ignore|instead|except|skip|avoid|cancel|only the first (?:section|part|page|sentence|paragraph))\b/,
  /\b(?:translate|summarize this (?:request|message)|rewrite (?:this|the message)|prompt|sample|example|template|quote|quoted|log|literal|instruction\w*|wording|sentence|phrase|typo|spell\w*|punctuat\w*|filename|file name|path|rename|delete|create|creating|propos\w*|plan|explain how|how (?:do|would|can)|tutorial|simulate|pretend|given text|discuss|imagine|suggest|possible|either|permission\w*|privat\w*|secret\w*|password\w*|token\w*)\b/,
  /\b(?:git|branch|commit|revision|version|histor\w*|yesterday|previous|older|diff|index|staged|remote|archive\w*|outside|elsewhere|not (?:this|in)|another (?:folder|project)|directory|other (?:project|branch)|backup|copy|lines?|first \d+|last \d+|excerpt|snippet|portion|header|bytes?|characters?|metadata|size|modified|exists?|head|tail|checksum)\b/,
  /\b(?:si|quizas|luego de|manana|ayer|anterior\w*|espera\w*|antes de (?:leer|abrir)|solo (?:cuando|despues de)|sin (?:leer|abrir|usar)|no (?:abras|leas|uses|consultes|toques|hagas|accedas)|nunca|todavia|autoriz\w*|permiso\w*|texto|enunciado|ejemplo\w*|plantilla|tradu\w*|reescri\w*|frase|mensaje citado|instrucc\w*|cita\w*|ruta|nombre del archivo|crea|crear|crees|elimina\w*|borr\w*|renom\w*|rama|linea\w*|parrafo\w*|primer\w* \d+|ultim\w* \d+|fragmento\w*|tamano|metadatos|existe|privad\w*|secret\w*)\b/,
  /\b(?:demain|hier|attend\w*|plus tard|une fois|avant (?:de lire|d'ouvrir)|apres (?:mon|ma|avoir)|seulement quand|sans (?:lire|ouvrir|utiliser)|ne (?:lis|lisez|consulte\w*|regarde\w*|charge\w*)|n'ouvre\w*|jamais|interdit|accord|approbation|autorisation|exemple\w*|modele|tradui\w*|reformule\w*|consigne\w*|citation|chemin|nom du fichier|cree\w*|supprim\w*|renomm\w*|branche|lignes?|extrait|passage|taille|metadonnees|existe|precedent\w*|ancienne|prive\w*)\b/,
];
const intent = [
  /\b(?:apply|fix|repair|correct|debug|change|update|modify|edit|read|open|check|look (?:at|in)|using|use|from|based on|according to|in the file|extract|summarize)\b/,
  /\b(?:aplica\w*|corrig\w*|corrij\w*|arregl\w*|repar\w*|modifica|actualiza|lee|abre|consulta|usa\w*|utiliza\w*|segun|a partir de|del archivo|extrae|resume|de acuerdo con)\b/,
  /\b(?:applique\w*|repar\w*|rectifie\w*|modifie\w*|lis|lisez|ouvre\w*|consulte\w*|utilise\w*|selon|dans le fichier|a partir de|d'apres|extrais|resume\w*)\b/,
];

export function firstRead(request, { approved, files } = {}) {
  if (approved !== true || !Array.isArray(files) || typeof request !== 'string' ||
      request.length > 2048 || request.trim().length < 12 ||
      /[\p{C}\p{Zl}\p{Zp}]|["«»“”<>\\$@#|;]|\x60{2}|https?:|(?:^|\s)['‘]|['’](?:\s|$)/iu.test(request)) return null;
  const matches = [...request.matchAll(token)];
  if (matches.length !== 1) return null;
  const [{ 0: name, index }] = matches;
  if (!path.test(name) || name.length > 160) return null;
  const before = request.slice(0, index), after = request.slice(index + name.length);
  if (!/(?:^|\s|\s\x60)$/.test(before) || !/^\x60?(?:$|[\s,!?]|[.:](?:\s|$))/.test(after) ||
      before.endsWith('\x60') !== after.startsWith('\x60')) return null;
  const authorized = files.filter(f => typeof f?.path === 'string' && f.path.toLowerCase() === name.toLowerCase());
  const [entry] = authorized;
  if (authorized.length !== 1 || entry.path !== name || entry.whole !== true ||
      !Number.isSafeInteger(entry.bytes) || entry.bytes < 1 || entry.bytes > 4096) return null;
  const text = (before + ' FILE ' + after).normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('’', "'").replace(/\s+/g, ' ').toLowerCase();
  if (decline.some(re => re.test(text)) || !intent.some(re => re.test(text))) return null;
  return { path: entry.path };
}
