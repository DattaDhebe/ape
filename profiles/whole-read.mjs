// A path is never permission. This decision only ranks a read within the
// host's explicitly approved public documents. No I/O and no model call.
import { validInventory } from './approved-files.mjs';

const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  .replaceAll('’', "'").replace(/\s+/g,' ').trim();
const filename = /(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+\.[a-z][a-z0-9_-]*/gi;
const rejected = /(?:^|[-_/])(?:agents?|rules?|claude|copilot|gemini|instructions?|prompts?|personal|private|keys?|prive|privad[ao])(?:[-_/.]|$)/;
const direct = /\b(?:read|open|consult|review|check|look through|go through|use|lee|lea|leer|leete|abre|abra|consulta|consulte|revisa|revise|repasa|utiliza|usa|lis|lire|lisez|consultez|parcours|parcourez|ouvre|ouvrez|utilise|utilisez)\b/g;
const whole = /\b(?:entire(?:ly)?|whole|full(?:y)?|complete(?:ly)?|all of|entirety|start to finish|beginning to end|end to end|cover to cover|todo|toda|entero|entera|complet[ao]|integr[ao]|integramente|de principio a fin|de inicio a fin|tout|toute|entier|entiere|entierement|integral(?:e|ement|ite)?|du debut a la fin|en totalite|en entier|bout en bout)\b/;
const local = /\b(?:project|repository|repo|proyecto|repositorio|projet|depot|workspace|espace de travail)\b/;
// Restrict the words that can connect an explicit read verb to a path.
// A complete answer or a complete report elsewhere isn't a full-file read.
const link = new Set(('the this that our my your of in from current currently latest up to date present available project local repository repo workspace working tree now its here ' +
  'copy as it stands is right stored checked out named called file document version entirety text contents content entire entirely whole full fully complete completely all through ' +
  'start finish beginning end cover el la los las de del al en por para ese este esta mi nuestro nuestra un una todo toda su ' +
  'archivo fichero texto contenido documento version copia proyecto repositorio actual actualizada actualizado ultima ultimo vigente ' +
  'tal como esta entero entera completo completa integro integra integramente principio inicio fin a y que hay ' +
  'l le les du des dans ce cet cette mon notre au jour tout toute celui celle et son tel qu il est d abord ' +
  'entier entiere integral integrale integralement integralite entierement totalite complet complete debut jusqu fin bout ' +
  'fichier texte contenu document version copie espace travail present qu il se trouve projet depot actuel actuelle derniere dernier').split(' '));
const terms = (...patterns) => new RegExp('\\b(?:' + patterns.join('|') + ')\\b');
const answer = terms(
  "json|label|classify|categor\\w*|choose|select|pick|route|decide|provide|show|give|send|reply",
  "return|respond|answer|write|draft|compose|create|summari[sz]e|prepare|tell|which|what|report",
  "message|notice|identify|assign|determine|indicate|redact\\w*|escri\\w*|respon\\w*|devuelv\\w*",
  "contesta\\w*|indic\\w*|elige|elij\\w*|clasifi\\w*|entreg\\w*|dime|dame|etiqueta|prepar\\w*|nombre",
  "mensaje|aviso|determina|renvoi\\w*|renvoy\\w*|repon\\w*|choisi\\w*|classe\\w*|envoie\\w*|ecri\\w*",
  "redig\\w*|fourn\\w*|donne\\w*|indiqu\\w*|resume\\w*|annonce|mot|libelle|etiquette|quel\\w*",
  "determine\\w*");
const refuse = [
  // Nonlocal sources, competing snapshots and requests about the path itself.
  terms(
    "email|e-mail|mail|attached|attachment\\w*|inbox|correo|adjunt\\w*|courriel|jointe?s?|paste\\w*",
    "pega\\w*|colle\\w*|branch\\w*|revision\\w*|previous|old|earlier|historic\\w*|backup|snapshot",
    "yesterday|archivo anterior|rama|antigu\\w*|ayer|anterior\\w*|copie de|ancien\\w*|precedent\\w*|hier",
    "diff|commit|git|remote|external|extern\\w*|link|symlink|url|compare\\w*|compar\\w*|path|chemin",
    "ruta|metadata|checksum|hash|filename|bytes?|timestamp\\w*|confidential|priva\\w*|prive\\w*",
    "secret\\w*"),
  // Hypotheticals, deferrals, quotes and instructions to change the project.
  terms(
    "reword|rewrite|explain how|hypothetical|dialogue|quotation|example|the following request",
    "command|asked|said|dijo|consigna|pretend|imagine\\w*|suppose|ejemplo|exemple|quote\\w*|cita\\w*",
    "consigne suivante|sentence|frase|phrase suivante|prompt\\w*|translate\\w*|tradu\\w*|rephrase",
    "reformul\\w*|hypothe\\w*|hipote\\w*|instead|wait\\w*|unless|hold off|later|tomorrow|pending|not yet",
    "defer|postpone|cancel|cancela|cancele|annul\\w*|only if|when i|once i|after i|until",
    "before (?:you )?(?:open|read)|ask me|approval|permission|authoriz\\w*|autoriza\\w*|autorisa\\w*",
    "aprob\\w*|espera\\w*|permiso|cuando|hasta que|luego|solamente si|manana|siempre que|mas tarde",
    "todavia|aun|solo si|attend(?:s|ez|re|ons|ant)?|accord|approb\\w*|seulement si|quand|plus tard",
    "apres mon|si je|stop|pause|edit|save|delete|remove|rename|modify|append|overwrite|replace",
    "commit|patch|fix|repair|run|execute|modifi\\w*|guard\\w*|borra\\w*|elimin\\w*|sustituy\\w*|cambia\\w*",
    "edita\\w*|ejec\\w*|ecris dans|enregistr\\w*|ajout\\w*|remplac\\w*|supprim\\w*|execut\\w*|corrig\\w*"),
  terms(
    "excerpt|snippet|partial|part of|lines?|paragraph\\w*|rows?|headings?|header|footer|section\\w*",
    "pagina\\w*|page\\w*|fragment\\w*|parraf\\w*|seccion\\w*|lineas?|lignes?|extrait|partie de|passage",
    "except\\w*|salvo|sauf|skip|omit\\w*|ignora\\w*|ignore\\w*"),
  /\b(?:never|not|don't|dont|cannot|can't|avoid|without (?:reading|opening)|no (?:lo |la |se )?(?:le\w*|abr\w*|us\w*|consult\w*|mires|acced\w*|env\w*|quier\w*)|nunca|sin (?:leer|abrir)|evit\w*|ne|jamais|sans (?:lire|ouvrir)|pas (?:le |la )?(?:lire|ouvrir|consulter))\b|\bn'|\w+n't\b/,
];

function instruction(s) {
  for (const m of s.matchAll(direct)) {
    const prefix = s.slice(0,m.index).trim();
    // An explicit request, not a report of what somebody else read.
    if (prefix && !/(?:^|[,;]\s*)(?:and |then |first |please |can you |could you |would you |would you please |could you please |can you please |please first |por favor |primero |puedes |podrias |antes de responder |d'abord |merci de |peux-tu |pouvez-vous |veuillez |commence par |commencez par |puis )$/u.test(prefix+' ') &&
        !/[,;]$/.test(prefix)) continue;
    const words = s.slice(m.index + m[0].length).replace(/[',()]/g,' ').trim().split(/\s+/);
    const path = words.indexOf('@');
    if (path < 0 || path > 20 || words.slice(0,path).some(t => !link.has(t))) continue;
    let end = path + 1;
    while (end < path + 16 && link.has(words[end])) end++;
    const scope = words.slice(0,end).join(' ');
    if (whole.test(scope) && local.test(scope)) return true;
  }
  return false;
}

export function wholeRead(request, approved) {
  if (typeof request !== 'string' || request.length > 2048 || !validInventory(approved) ||
      /[\p{C}\p{Default_Ignorable_Code_Point}\u2028\u2029“”‘«»"<>\\@[\]{}|]/u.test(request) ||
      /(?:^|[^\p{L}])['’]|['’](?=$|[^\p{L}])/u.test(request)) return null;
  const files = [...request.matchAll(filename)];
  if (files.length !== 1) return null;
  const [{ 0:path, index }] = files;
  if (!/\.(?:md|txt)$/.test(path) || rejected.test(path)) return null;
  let allowed = false;
  for (let i = 0; i < approved.length; i++) {
    if (Object.getOwnPropertyDescriptor(approved,i).value === path) allowed = true;
  }
  if (!allowed) return null;
  let before = request.slice(0,index), after = request.slice(index + path.length);
  if (before.endsWith('\x60') && after.startsWith('\x60')) {
    before = before.slice(0,-1);
    after = after.slice(1);
  }
  if (!/\s$/u.test(before) || !/^(?:$|[\s.,!?:;)])/u.test(after) || /[\/\x60]/.test(before+after)) return null;
  if (/^[.,!?:;)]\S/.test(after)) return null;
  const text = fold(before+'@'+after);
  if (/\b(?:when|once|as soon as|after|cuando|despues de|apres|une fois|avant que)\b[^.?!;]{0,70}\b(?:read|ouvre|lis|lee|consult[a-z]*)\b/.test(text) ||
      !answer.test(text) || refuse.some(rule => rule.test(text))) return null;
  // A downstream condition on a field is different from consent to a read.
  if (/\b(?:if|si|provided|when|cuando|quand|once|after|des que)\b[^.!?;]{0,80}\b(?:approv\w*|allow\w*|permi\w*|autori\w*|confirm\w*|read|abr\w*|leas?|lis|consult\w*|poder|pouvez|able|possible|available)\b/.test(text) ||
      /\b(?:instead|do nothing|on hold|stand by|hold on|don't|no (?:hagas|ahora)|deja\w* para|demain|demande\w* moi|plus tard|autorise\w*)\b/.test(text)) return null;
  const scope = text.split(/[.?!;]/).find(s => s.includes('@'));
  if (!scope || /\b(?:if|si|only when|possibly|maybe|quizas|peut-etre|instead|but|pero|mais)\b/.test(scope.split(/\b(?:json|return|devuelv\w*|renvoi\w*|draft|write|redact\w*|redig\w*)\b/)[0])) return null;
  return instruction(scope.trim()) ? path : null;
}
