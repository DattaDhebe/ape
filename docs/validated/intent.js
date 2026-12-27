'use strict';

// Experimental, tool-free request screening. Only an instruction about the
// requested answer can select its form. Quoted material and a pasted function
// are never allowed to supply a command. This code cannot initiate a call.
function intent(request) {
  if (typeof request !== 'string' || request.length > 8192 || request.trim().length < 100 ||
      /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029]/u.test(request)) return null;
  const fn = /\n\s*function\s+([A-Za-z_$][\w$]*)\s*\([^()\n]*\)\s*\{/.exec(request);
  const prefix = fn ? request.slice(0, fn.index) : request;
  if (fn && (!request.trimEnd().endsWith('}') || /\n\s*function\b/.test(request.slice(fn.index + fn[0].length)))) return null;
  // Normalize only the inspection copy. Preserve exact user bytes for both clients.
  const raw = prefix.trim().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
  if (/^["'“«\x60]|<\/?\w|~~~|\x60{3}|(?:^|\n)\s*(?:>|(?:user|system|assistant|developer|prompt|example|ejemplo|exemple|quote|transcript|chat)\s*:)|https?:|(?:\w|\/)\.(?:md|txt|jsonl?|ndjson|tsv|csv|xlsx|log|pdf|[cm]?[jt]sx?|py)\b/.test(raw)) return null;
  const veto = [
    /\b(?:instru(?:ction|ccion)\w*|consignes?|prompts?|systeme?|rephrase|reformul\w*|translate|tradu\w+|critique|resum\w*|quoted?|citation|verbatim|hypoth\w+|template|plantilla|transcri\w+|imagine|imagina|suppose|supposons|example|exemple|ejemplo|pretend|asks?|asked|asked me|says|wrote|ecrit|dice|escribio|cita|ignore previous|override|disregard|contient la phrase)\b/,
    /\b(?:repository|repo|depot|repositorio|workspace|git|fichiers?|archivos?|files?|documento|attachment|attached|uploaded|screenshot|adjunt\w+|capture|jointe?s?|tableur|pdf|terminal|browser|command|deploy|permiso|credential\w*|secrets?|password\w*|permissions?|mcp|website|outil|execut\w*|run tests?|commit|enregistre|guardar?|install|send it|publish|put it in|write to|look up|consulta|consulte|api|endpoint)\b/,
    /\b(?:previous|previously|last (?:conversation|time|chat)|shared|earlier|as before|same as|you (?:wrote|said|gave)|history|above|context|as usual|usual (?:rule|format|criteria|template)|missing|not yet|not included|prior|before you|first tell|later|wait|ask me|if needed|if you|unclear|ambiguous|unsure|maybe|perhaps|instead of|whether|don't (?:reply|answer|return)|do not (?:return|reply|answer|write)|how (?:do|would|can)|should i|until i)\b/,
    /\b(?:anterio\w*|acord\w*|mismo\w*|comparti|envie|aun no|todavia|ayer|antes de|una vez que|cuando te|si te|si puedes|si falta|falta\w*|quizas|espera a|por ahora|no (?:quiero|me|te|respond\w*|devuelv\w*|redact\w*|escrib\w*)|preceden\w*|ci-dessus|deja|avais|avions|notre dernier|pas encore|plus tard|comme avant|comme d'habitude|attends?|manqu\w*|quand (?:je|tu)|si tu|si je|ne (?:reponds|fais|redige|donne|renvoie)|avant de|demande-moi)\b/,
    /\b(?:also|as well as|afterwards|separat\w+|second (?:version|task|step|draft)|alternative\w*|in addition|along with|followed by|two (?:versions|tasks|drafts)|then (?:\w+ )?(?:give|tell|make|show|summari\w*|write|explain|provide|produce|add|draft|send)|ademas|tambien|otra (?:version|tarea)|por separado|despues de|y luego|aussi|ensuite|egalement|deux (?:taches|versions)|deuxieme|en plus|separement|puis (?:redige|donne|explique|ajoute|prepare|ecris))\b/,
    /\b(?:do not (?:attempt|start)|with the data (?:provided|sent)|attached|second (?:part|reply)|and (?:an|a) (?:explanation|summary|note|list)|for each|then separately|in a separate|priorities we|y (?:un|una) (?:lista|explicacion|nota)|pide(?:me)?|aclaracion|primero|te pase|que te di|me falta|nos falta|hasta que|luego|de momento|si no sabes|me diras|nuestro ultimo|me diras|comme convenu|a part|tout a l'heure|tout d'abord|a venir|plus haut|commence par|en attendant|dans un second|je t'ai|me dire|lorsque je|deux phrases en plus|et ajoute|tu as|envoie-moi|rien pour le moment)\b/,
    /\b(?:wrapped|wrap in|code block|in markdown|with markdown|en markdown|avec markdown|en un bloque|dans un bloc|retry|no retries|single attempt|one attempt|un solo intento|un seul essai)\b/,
  ];
  const text = raw.replace(/"[^"\n]*"|«[^»]*»|“[^”]*”|\x60[^\x60\n]*\x60|(?<!\w)'[^'\n]*'(?!\w)/g, ' # ');
  if (/["“”«»\x60]/.test(text) || veto.some(r => r.test(text))) return null;

  const scope = /\b(?:only|just|exactly|nothing else|bare|raw|alone|solo|sola|solamente|unicamente|nada mas|sin mas|uniquement|seulement|rien d'autre|juste|brut[e]?)\b/;
  const ask = /\b(?:return|give|provide|print|output|send|reply|respond|extract|i (?:need|want)|devuelve(?:me)?|contesta|responde|dame|entrega|extrae|muestra|necesito|quiero|renvoie|renvoyer|reponds?|fournis|retourne|donne|rends?|extrais|je veux)\b/;
  const sentences = text.split(/[.!?;\n]/).map(s => s.trim()).filter(Boolean);
  const targets = sentences.filter(s => s.length < 320 && scope.test(s) && ask.test(s));
  const rawJSON = /\bjson\b/;
  const label = /\b(?:labels?|tags?|category|category name|one word|one of|etiquetas?|categoria|una palabra|etiquettes?|libelle|un mot|categorie)\b/;
  const js = /\b(?:function|funcion|fonction|javascript|js)\b/;
  const ranges = [...text.matchAll(/\b([1-9]\d{1,2})(?:\s*[-–]\s*|\s+(?:to|and|a|y|et)\s+)([1-9]\d{1,2})[ -]+(?:words?|mots?|palabras?)\b/g)];
  const kinds = [!!fn, rawJSON.test(text), targets.some(s => label.test(s)), ranges.length > 0];
  if (kinds.filter(Boolean).length !== 1) return null;
  if (ranges.length === 1) {
    const [, lo, hi] = ranges[0];
    if (+lo > +hi || +hi > 250 || /\b(?:each|per|cada|chaque|ideally|approximately|roughly|environ|aprox\w*|heading|word count|number of words)\b/.test(text) ||
        !/^(?:(?:please|por favor|merci de) )?(?:write|draft|compose|prepare|redige|rediger|ecris|escribe|redacta|prepara)\b/.test(text) ||
        !/\b(?:note|message|email|e-mail|announcement|notice|invitation|memo|update|alert|reminder|post|bulletin|paragraph|description|summary|aviso|mensaje|recordatorio|correo|nota|invitacion|anuncio|comunicado|parrafo|communique|annonce|texte|courriel|rappel|paragraphe)\b/.test(text)) return null;
    return { topic: 'writing', lo: +lo, hi: +hi };
  }
  const more = text.replace(/\b(?:without|no|sans|ni|sin)\b(?:[ ,]+(?:any|aucun|markdown|balises?|backticks?|code|fences?|or|nor|and|ni|ou|texto|adicional|commentary|comments?|explanations?|explications?|explica\w*|intro|preamble|commentaires?|text|extra|formato|introduction))+\b/g, '');
  if (/\b(?:explain\w*|explanation|explica\w*|explique\w*|explication\w*|and (?:draft|write|show|discuss|send|give)|y (?:redacta|escribe|muestra)|et (?:ecris|redige|ajoute)|markdown|backticks|plus a|reasoning)\b/.test(more)) return null;
  if (fn && targets.some(s => js.test(s)) && /\b(?:fix|repair|correct\w*|corrig\w*|repar\w*|arregl\w*|rectifi\w*)\b/.test(text)) {
    return { topic: 'code', name: fn[1] };
  }
  if (targets.some(s => rawJSON.test(s) && /\b(?:object|objeto|objet)\b/.test(s)) &&
      !/\b(?:schema|array of objects|objects|objetos|objets|script|parser)\b/.test(text)) return { topic: 'extraction' };
  if (targets.some(s => label.test(s)) && /[,|/]|\bor\b|\bou\b|\bo\b/.test(text)) return { topic: 'classification' };
  return null;
}

if (typeof module === 'object') module.exports = { intent };
else window.apeIntent = intent;
