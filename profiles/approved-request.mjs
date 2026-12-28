// Experimental. Only a trusted local host can name documents and pin their
// contents. Never learn approvals from a prompt, model output or source text.
import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { validInventory, readApproved } from './approved-files.mjs';

const fileName = /(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+\.[a-z][a-z0-9_-]*/gi;
const refusedName = /(?:^|[-_/])(?:agents?|claude|copilot|gemini|instructions?|prompts?|personal|private|keys?)(?:[-_/.]|$)/;
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'")
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Require a relation to the contents, not just the presence of a filename.
// Read verbs can stand on their own. A preposition needs a task as well.
const contexts = [
  {
    read: /\b(?:read|open|consult|use|using|look (?:at|in)|review|summari[sz]e|classify|parse|extract from|based on|according to|refer to|check)$/,
    relation: /\b(?:from|in|of|per|on|with|at)$/,
    task: /\b(?:extract|return|classify|route|label|summari[sz]e|draft|write|give|tell|provide|identify|report|list|what|which|find|choose|select|pick|reply|answer|respond|show|send back|categorize|convert|pull|need|want)\b/,
  },
  {
    read: /\b(?:lee|lea|abre|abra|usa|use|utiliza|utilice|consulta|consulte|revisa|revise|segun|a partir de|con base en|basandote en|resume|clasifica|leyendo|usando)$/,
    relation: /\b(?:en|de|del|con|desde|sobre)$/,
    task: /\b(?:extra[eiga]\w*|devuelv\w*|clasifi\w*|redact\w*|respond\w*|contesta\w*|resume\w*|indica\w*|dame|dime|escribe\w*|identific\w*|elija|elige|genera\w*|determina\w*|entrega\w*|que|cual|necesito|quiero)\b/,
  },
  {
    read: /\b(?:lis|lisez|ouvre[sz]?|selon|d'apres|a partir de|en utilisant|consulte[sz]?|utilise[sz]?|resume[sz]?|classe[sz]?|en lisant|en te basant sur)$/,
    relation: /\b(?:dans|du|de|avec|sur|depuis)$/,
    task: /\b(?:extrai\w*|renvoi\w*|retourn\w*|repond\w*|ecri\w*|class\w*|resum\w*|redig\w*|indiqu\w*|donne\w*|fourn\w*|choisi\w*|determin\w*|identifi\w*|quel\w*|souhaite|besoin|veux)\b/,
  },
];

// Negative output-format instructions apply to the answer. Keep all other
// prohibitions and conditions visible, including ones after the requested task.
const formatting = [
  /\b(?:without|no|do not (?:add|include)|don't (?:add|include)) (?:any )?(?:extra |additional |other )?(?:commentary|comments?|explanations?|text|prose|markdown|code fences?|preamble|formatting|keys?|fields?)\b/g,
  /\b(?:sin|no (?:anadas|incluyas|agregues)) (?:mas )?(?:explicacion(?:es)?|comentarios?|texto|markdown|campos?|claves?)(?: extra| adicionales?)?\b/g,
  /\b(?:sans|pas de) (?:explications?|commentaires?|texte|markdown|champs?|cles?)(?: supplementaires?)?\b/g,
];
const conflict = [
  // Deferred permission, negation, metadata, partial views and other versions.
  /\b(?:if|may|might|maybe|whether|unless|before|after|until|when|once|wait|first|last|not|no|never|nothing|without|avoid|skip|omit|ignore|except|instead|stop|cancel|leave|later|tomorrow|yesterday|yet|pending|permission\w*|approv\w*|confirm\w*|ask|allow\w*|hold|previou\w*|earlier|old\w*|histor\w*|revisions?|staged|branch|commit|remote|filename|path|name of|size|exist\w*|title|header|excerpt|section|part of|lines?|pages?|paragraphs?|beginning|end of|snippet|private|sensitive|secret\w*|confidential)\b|\w+(?:n't|not)\b/,
  /\b(?:si|sin|cuando|antes|despues|hasta|salvo|nunca|evita\w*|omite\w*|ignora\w*|esper\w*|aplaza\w*|autoriza\w*|aprob\w*|permiso\w*|confirma\w*|manana|luego|tarde|todavia|primero?s?|primera\w*|ultim\w*|privad\w*|anterior\w*|antigu\w*|ayer|ruta|nombre del archivo|tamano|existe|fragmento|titulo|lineas?|paginas?|parrafos?|seccion|cabecera|historial|rama)\b/,
  /\b(?:ne|non|pas|jamais|sans|quand|avant|apres|sauf|attend\w*|accord|une fois|demain|plus tard|hier|ancien\w*|precedent\w*|premier\w*|derni\w*|prive\w*|confirm\w*|autorisa\w*|approbation|chemin|nom du fichier|taille|existe|titre|extrait|lignes?|pages?|paragraphes?|partie|passage|debut|historique|branche)\b|\bn'/,
  // Quoted instructions, hypothetical tasks, external actions and edits.
  /\b(?:git|version\w*|metadata|metadatos|metadonnees|diff|bytes?|url|link|prompt\w*|instru\w*|example\w*|exemple\w*|ejemplo\w*|traduc\w*|tradui\w*|traduction|translat\w*|quot\w*|literal\w*|phrase|frase|citation|cita|dict\w*|typo|syntax|syntaxe|spelling|ortograf\w*|punctuat\w*|puntuacion|ponctuation|imagin\w*|simul\w*|pretend|reword|repeat|mock|hypothet\w*|hypothetique|how (?:can|do|would|should)|should (?:i|we)|como (?:puedo|se)|comment faire|suppose|rephrase|how to|whether to|what does the command|ask\w*|told|says|dijo|dice|dit|demande|compare\w*|comparar|template|plantilla|modele)\b/,
  /\b(?:code|fix|edit\w*|debug|repair\w*|patch\w*|correct\w*|implement\w*|refactor\w*|modif\w*|chang\w*|updat\w*|create|overwrite|write (?:to|into)|save|store|delete|remove|replace|rename|move|append|insert\w*|run|execute|command|script|test\w*|function|publish|upload|download|push|deploy|send to|codigo|cambi\w*|corrig\w*|corrij\w*|actualiza\w*|escribe en|guard\w*|reempla\w*|sustitu\w*|elimin\w*|anad\w*|agreg\w*|crea\w*|ejecut\w*|funcion|program\w*|borr\w*|arregl\w*|repar\w*|rectifi\w*|mets? a jour|supprim\w*|effac\w*|deplac\w*|cree\w*|remplac\w*|ajout\w*|enregistr\w*|renomm\w*|ecris dans|execut\w*|fonction)\b/,
];

export function requestedDocument(request, allowed) {
  if (typeof request !== 'string' || request.length > 2048 || !validInventory(allowed) ||
      allowed.some(p => !/\.(?:md|txt)$/.test(p) || refusedName.test(p)) ||
      /[^\p{Script=Latin}\p{M}0-9 .,;:?!¿¡%_\-\/()'"’\x60{}\[\]=]/u.test(request)) return null;
  const matches = [...request.matchAll(fileName)];
  if (matches.length !== 1) return null;
  const [{ 0: name, index }] = matches;
  if (!allowed.includes(name)) return null;
  let before = request.slice(0, index), after = request.slice(index + name.length);
  if (before.endsWith('\x60') && after.startsWith('\x60')) {
    before = before.slice(0, -1);
    after = after.slice(1);
  }
  if (!before.endsWith(' ') || !/^(?:$| |[.,:;?!](?: |$))/.test(after) ||
      /[/"\x60]|(?:^| )['’]|['’](?: |$)|[;:]/.test(before) || /\//.test(after)) return null;
  const lead = fold(before).replace(/^(?:¿|¡)/, '').replace(
    / (?:the (?:project )?(?:file|document|report)|el (?:archivo|fichero|documento)|le (?:fichier|document))$/, '');
  const rest = fold(after);
  // Writing a message *in* a named file is ambiguous about destination.
  if (/\b(?:in|into|to|en|dans|sur)$/.test(lead) &&
      /\b(?:write|draft|put|place|send|output|return|give|deliver|escrib\w*|redact\w*|pon|dej\w*|ecri\w*|redig\w*|mets?)\b/.test(lead)) return null;
  let intent = lead + ' ' + rest;
  for (const rule of formatting) intent = intent.replace(rule, ' ');
  if (conflict.some(rule => rule.test(intent))) return null;
  if (!contexts.some(({ read, relation, task }) => read.test(lead) || relation.test(lead) && task.test(intent))) return null;
  return name;
}

export async function approvedContext(root, request, pins) {
  try {
    if (!pins || types.isProxy(pins) || Object.getPrototypeOf(pins) !== Object.prototype) return null;
    const paths = Reflect.ownKeys(pins);
    const path = requestedDocument(request, paths);
    if (!path || paths.some(key => {
      const d = Object.getOwnPropertyDescriptor(pins, key);
      return !d.enumerable || typeof d.value !== 'string' || !/^[a-f0-9]{64}$/.test(d.value);
    })) return null;
    const digest = pins[path];
    const text = await readApproved(root, path, paths);
    if (text === null || createHash('sha256').update(text).digest('hex') !== digest) return null;
    return Object.freeze({ path, text });
  } catch {
    return null;
  }
}
