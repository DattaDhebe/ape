import { pathToFileURL } from 'node:url';

// Experimental UserPromptSubmit hook. It cannot issue commands, inspect
// documents, add labels to the prompt or change what the user typed.
export const reminder = 'For a single classification only, check the facts against the rules, including exceptions. Reply with the exact matching label alone. Preserve spelling and case. Follow project and user constraints.';

// Restrict activation to an explicit output request in a standalone
// sentence. Skip quotations, multiple deliverables, file requests, code
// changes and discussion about prompts. Never interpolate matched words.
const exclude = [
  /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}"“”«»<>\\/\x60{}[\]@$]|(?:^|\s)['‘]|['’](?:\s|$)|\.\p{L}/u,
  /(?:^|[^\p{L}])(?:file|attachment|document|readme|path|archivo|adjunto|fichero|documento|fichier|pièce jointe|ci-joint|dossier|json|xml|csv|markdown|regex|prompt|template|example|ejemplo|exemple|instruction|instrucci[oó]n|consigne|quote|quoted|translate|rewrite|tradu\p{L}+|réécri\p{L}+|cita|citation|tutorial|simulate|sample|hypothetical|ignore|ignora|disregard|previous|system|sistema|système|secrets?|passwords?)s?(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:fix|implement|edit|write|generate|change|modify|update|create|patch|refactor|build me|añade|arregla|crea|modifica|escribe|genera|actualiza|cambia|implementa|ajoute|modifie|corrige|écris|génère|crée|rédige|mets à jour|fonction|función|function|script|parser|schema|component|endpoint|command|comando|commande)s?(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:instead|also|both|each|multiple|formatting|then give|justify|describe|explain|discuss|confidence|compare|include|además|también|ambos|cada|varias|explica|justifica|describe|incluye|compara|confianza|luego|ensuite|aussi|chaque|plusieurs|explique|justifie|décris|inclus|confiance|précise|puis)(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:do not|don't|don’t|never|avoid|not yet|later|maybe|not sure|how to|how would|what if|no (?:me |lo )?(?:devuelv|respond|contest|clasifi|indiq|des|elij|quier)|más tarde|quizás|tal vez|ne (?:répond|renvo|class|donn|me |pas)|n'[a-z]|plus tard|peut-être|si je|quand je|if i ask)(?![0-9])/iu,
  /(?:^|[^\p{L}])(?:before you|plan to|asks? (?:me|you) to|says?|told|wrote|te pide|pide que|dice|demande de|dit|ordonne|pide|cites?|citer|reformule|examine|comment on|summari[sz]e|resume|résume|two labels|dos etiquetas|deux étiquettes|per (?:line|row)|por (?:línea|fila)|par (?:ligne|élément)|when i|cuando te|lorsque je|please wait|espera|attends?|instructions?|feedback|test case|interface|button|botón|bouton)(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:text|input|note|message|example|comment|user|customer|texto|mensaje|comentario|usuario|cliente|texte|extrait|remarque|utilisateur|client)\s*:/iu,
];

const directives = [
  /^(?:please )?(?:reply|respond|answer|return|give|send|output|print|say|provide|use|choose|pick|select|show)(?: me)?(?: with)? (?:just |only |exactly |one |a |the |single |matching |chosen |correct |exact |resulting |final |applicable |appropriate |class |category |status |name of the ){0,7}(?:label|category|status|class|code|option|category name|word)(?: only| alone| and nothing else|,? (?:without|no) (?:an? |any )?(?:explanation|commentary|other text))?$/iu,
  /^(?:por favor,? )?(?:responde|contesta|di|dime|devuelve|indica|da|dame|muestra|elige|selecciona)(?: con)? (?:solo |sólo |únicamente |solamente |exactamente |una |un |la |el |nombre de la |nombre del |única |único ){0,7}(?:etiqueta|categoría|estado|opción|clase|código|palabra)(?: exact[oa]| correct[oa]| elegid[oa]| correspondiente| final| a secas| y nada más|,? sin (?:explicación|comentarios))*$/iu,
  /^(?:réponds?|répondez|renvoie|renvoyez|retourne|donne|indique|choisis|choisissez|affiche|fournis)(?:-moi)? (?:seulement |juste |uniquement |exactement |avec |par |un |une |seul |seule |le |la |l['’]|nom de la |nom du ){0,7}(?:étiquette|libellé|catégorie|statut|classe|option|code|mot)(?: exact| exacte| correct| correcte| choisi| choisie| correspondant| correspondante| final| seule| seul| uniquement| et rien d['’]autre|,? sans (?:explication|commentaire))*$/iu,
];
const exclusive = /(?:^|[^\p{L}])(?:only|just|exactly one|alone|nothing else|without explanation|no explanation|solo|sólo|únicamente|solamente|a secas|nada más|sin explicación|seulement|juste|uniquement|seule?|rien d['’]autre|sans explication)(?!\p{L})/iu;

export function singleLabel(raw) {
  if (typeof raw !== 'string' || raw.length > 2048 || raw.length < 65) return false;
  const request = raw.normalize('NFC').replace(/ +/g, ' ').trim();
  if (exclude.some(pattern => pattern.test(request))) return false;
  const parts = request.split(/[.?!](?:\s+|$)/u).filter(Boolean);
  if (parts.length < 2 || parts.length > 12) return false;
  const matches = parts.filter(p => p.length <= 112 && directives.some(rule => rule.test(p)));
  if (matches.length !== 1 || !exclusive.test(matches[0])) return false;
  const facts = parts.filter(p => p !== matches[0]).join(' ');
  return facts.length >= 48 && /[,;:]|(?:^|[^\p{L}])(?:if|or|when|otherwise|si|o|cuando|sino|ou|quand|sinon)(?!\p{L})/iu.test(facts);
}

export function submit(event) {
  if (event?.hook_event_name !== 'UserPromptSubmit' || !singleLabel(event.prompt)) return null;
  return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: reminder } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let text = '';
    for await (const part of process.stdin.setEncoding('utf8')) {
      if (text.length + part.length > 65536) { text = ''; break; }
      text += part;
    }
    const result = text && submit(JSON.parse(text));
    if (result) process.stdout.write(JSON.stringify(result) + '\n');
  } catch {
    // Malformed events leave the native request alone.
  }
}
