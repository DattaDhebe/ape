// Decide whether an ordinary request asks for an answer based on one
// approved text. No model, filesystem, task labels or filenames learned
// from prior tasks. Leave everything else to the original client.
import { validInventory } from './approved-files.mjs';

const marker = /\b(?:json|objects?|fields?|keys?|boolean\w*|objeto\w*|campos?|clave\w*|objet\w*|champ\w*|cles?|extra\w*|extract\w*)\b/;
const decision = /\b(?:classif\w*|classer?|classifie\w*|categori\w*|etiquet\w*|label\w*|tag|clasif\w*|categoria\w*|route|choi\w*|elij\w*|elig\w*|pick|choose|only|solo|unicamente|seulement|uniquement)\b/;
const prose = /\b(?:draft|write|summari[sz]\w*|sentence\w*|words?|note|message|reminder|notice|reply|announce\w*|e-?mail|redac\w*|escrib\w*|resum\w*|frases?|oracion\w*|palabras?|mensaje\w*|aviso|anuncio|respuesta|redig\w*|ecri\w*|phrases?|mots?|courriel|reponse|annonce|texte|avis)\b/;
const readOnly = /\b(?:read|use|using|according to|based on|consult|open|from|in|of|see|review|look at|lee|lea|us[ae]|usando|segun|utili\w*|consulta\w*|abre|con|en|de|del|desde|lis|lisez|consulte\w*|selon|d'apres|dans|du|avec|sur|ouvrez|ouvre)\b/;

// Filename mentions in a request about the wording, a derived artifact,
// a change to the project or a different snapshot are not source orders.
const incompatible = [
  /\b(?:dict\w*|punctuat\w*|ponctu\w*|puntu\w*|quot\w*|citation\w*|cita\w*|literal\w*|slogan|wrote|wants me|asked|says|dijo|dice|dit|consigne|instructions?|instrucciones?|prompt\w*|hypothe\w*|hipote\w*|example\w*|exemple\w*|ejemplo\w*|imagin\w*|pretend|simul\w*|proofread|syntax\w*|orthogr\w*|ortogr\w*|spelling|grammar|rephras\w*|reword\w*|rewrite|traduc\w*|tradui\w*|translate\w*|template|plantilla|modele|command\w*|comando\w*|tutorial|suggestions?|how (?:can|do|to|would)|como puedo|comment faire)\b/,
  /\b(?:branch\w*|rama\w*|version\w*|revision\w*|histor\w*|backup\w*|yesterday|previous|old|former|earlier|ayer|anterior\w*|antigu\w*|ancien\w*|precedent\w*|hier|git|commit|diff|staged|remote|latest snapshot|compare\w*|compar\w*|url|external|extern[ao]|externe|link|shortcut|symlink|alias|folder|directori\w*|directory|carpeta|dossier local|filesystem|workspace)\b/,
  /\b(?:filename\w*|file name|base ?name|extension\w*|path\w*|ruta\w*|chemin\w*|size|tamano|taille|exist\w*|metadata|metadatos|metadonnees|checksum|hash|bytes?|timestamps?|permissions?|permisos?|droits|lien|enlace|rename|renomm\w*|renombra\w*|modified|modification|nombre del archivo|nom du fichier|encoding|codificac\w*|encodage|secret\w*|sensitive|confidential|private|privad\w*|prive\w*)\b/,
  /\b(?:patch\w*|fix|repair\w*|repar\w*|bug|tests?|debug\w*|refactor\w*|implement\w*|edit\w*|modif\w*|overwrite|replace|rewrite|change|update|append|delete|remove|move|insert\w*|save|store|copy|upload|download|deploy|publish|execute|run|script|function|funcion|fonction(?! d[ue] )|codigo|progra\w*|arregl\w*|corrig\w*|corrij\w*|cambi\w*|actualiza\w*|reempla\w*|sustitu\w*|elimin\w*|borr\w*|guarda\w*|sobrescrib\w*|anad\w*|execut\w*|ejecut\w*|rectifi\w*|remplac\w*|enregistr\w*|ajout\w*|deplac\w*|supprim\w*|mets? a jour)\b/,
  /\b(?:first|last|only|just|top|bottom|primer\w*|ultim\w*|solo|unicamente|dernier\w*|seulement|uniquement)\b.{0,28}\b(?:page\w*|lines?|paragraph\w*|section\w*|header\w*|headings?|rows?|words?|characters?|title|part|beginning|pagina\w*|linea\w*|parraf\w*|seccion\w*|titulo\w*|fragment\w*|palabras?|partie|lignes?|titre|mots?)\b/,
  /\b(?:excerpt\w*|extracto\w*|extraits? (?:de|du)|snippet\w*|part of|partie de|parte de|header only|table of contents|word count|line count)\b/,
];
// Separate permission conditions from rules about the answer. A choice
// between response labels is not permission to choose between sources.
const deferred = /\b(?:approval|approve\w*|confirm\w*|authorize\w*|consent\w*|permitted|ask me|wait\w*|stop|hold off|cancel\w*|instead|yet|later|tomorrow|pending|not now|no ahora|pas maintenant|despues de|antes de|quand je|cuando te|when i|until i|once i|after i|avant de|apres mon|aprob\w*|autoriz\w*|autorisa\w*|approb\w*|accord|espera\w*|attend(?:s|ez|re|ons|ant)?|todavia|aun|luego|mas tarde|manana|demain|plus tard|peut-etre|maybe|perhaps|quizas|unless|provided that|only if|solo si|seulement si)\b/;
const restriction = /\b(?:no|never|not|without|avoid|omit|skip|except|ignore|exclude|refrain|forbid\w*|prohib\w*|do not|cannot|sin|nunca|evit\w*|omite\w*|ignora\w*|salvo|ne|pas|sans|jamais|sauf)\b|\b\w+n't\b|\bn'/;
const access = /\b(?:files?|document\w*|tools?|read\w*|open\w*|use|using|load\w*|access\w*|consult\w*|look|inspect\w*|include|copy|share|attach\w*|send\w*|source\w*|contents?|data|local|visit|browse|retrieve|closed|unread|archivo\w*|fichero\w*|fichier\w*|leer\w*|lea\w*|leas|abr\w*|us[ae]\w*|utili\w*|acced\w*|compart\w*|adjunt\w*|contenido\w*|outil\w*|lis\w*|lire|ouvr\w*|contenu\w*|acces\w*|joind\w*|partag\w*)\b/;

export function answerSource(request, inventory) {
  if (!validInventory(inventory) || Object.getPrototypeOf(inventory) !== Array.prototype ||
      Reflect.ownKeys(inventory).length !== inventory.length + 1 ||
      inventory.some(f => !/\.(?:md|txt)$/.test(f) ||
        /(?:^|[-_/])(?:agents?|claude|copilot|instructions?|prompts?|personal|private|keys?)(?:[-_/.]|$)/.test(f)) ||
      typeof request !== 'string' || request.length > 2048 ||
      /[\\\u0000-\u001f\p{Cf}\p{Default_Ignorable_Code_Point}]|:\/\/|\.\.\/|\x60\x60|[<>]/u.test(request)) return null;
  const mentions = [...request.matchAll(/[a-zA-Z0-9_./-]+\.[a-zA-Z][a-zA-Z0-9_-]*/g)];
  if (mentions.length !== 1) return null;
  const [{ 0: path, index }] = mentions;
  if (!inventory.includes(path)) return null;
  let head = request.slice(0, index), tail = request.slice(index + path.length);
  if (head.endsWith('\x60') && tail.startsWith('\x60')) {
    head = head.slice(0, -1);
    tail = tail.slice(1);
  }
  if (!/(?:^|[ (])$/.test(head) || !/^(?:$| |[),;:!?.](?: |$|[,.]))/.test(tail) ||
      /["«»“”„‘\x60]|(^| )['’]|['’]( |$)|\/|\.\./.test(head)) return null;
  const fold = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").replace(/ +/g, ' ').trim();
  const before = fold(head), after = fold(tail);
  const text = before + ' @ ' + after;
  if (/\b(?:not yet|not now|later on|don't|without opening|keep it closed|no lo|no la|por ahora|por el momento|por si|de momento|pour l'instant|ne le|ne la|pas encore|laisse ferme|a condition|provided|conditional|subject to|on hold|provisional|hypothetical|future)\b/.test(text) ||
      /\b(?:first|last|only|primer\w*|ultim\w*|premier\w*|dernier\w*)\b.{0,25}\b(?:section|pagina|linea|ligne|page|part|item|chunk|entry|bytes?|chars?)\b/.test(text) ||
      /\b(?:read|use|open|summarize|resume|lis|lee|consulte)\b.*\b(?:title|subtitle|headings?|file name|titulo|titre|excerpt|fragmento|parrafo|paragraphe|extracto)\b/.test(before)) return null;
  if (incompatible.some(p => p.test(text)) || deferred.test(text) ||
      /\b(?:if|when|once|before|until|after|si|cuando|antes|hasta|despues|quand|avant|apres|une fois)\b/.test(before) ||
      restriction.test(before) || /\b(?:write|put|output|draft|create|redact\w*|escrib\w*|redig\w*|ecri\w*)\b.*\b(?:to|into|in|en|dans|sur) (?:the file |el archivo |le fichier )?@$/.test(before + ' @')) return null;
  // Inspect every limiting clause even after the path and output contract.
  for (const clause of after.split(/[.!?;]/)) {
    if (restriction.test(clause) && access.test(clause)) return null;
    if (/\b(?:after|when|once|before|until|despues|cuando|antes|hasta|apres|quand|avant|une fois)\b/.test(clause) &&
        access.test(clause)) return null;
  }
  if (/\b(?:if|si)\b.{0,60}\b(?:allowed|needed|necessary|possible|permit\w*|necesari\w*|puedes|peux|necessaire)\b/.test(after)) return null;
  if (!marker.test(text) && !decision.test(text) && !prose.test(text)) return null;
  // An explicit read or source relation can occur anywhere in the lead.
  // A named subject at the start must be connected to a description of its contents.
  if (!readOnly.test(before) && !/\b(?:extract\w*|extrae\w*|extrai\w*|class\w*|clasif\w*|summari[sz]\w*|resum\w*)\b/.test(before) &&
      !/^(?:[ ,.:;-]*)(?:has|contains|lists|describes|includes|tiene|contiene|incluye|indica|recoge|contient|donne|presente|decrit)\b/.test(after)) return null;
  return path;
}
