// A second, independent screen for self-contained choice questions.
// Look for an explicit output restriction AND signs of several alternatives.
// No options are extracted for generation. The only output is a boolean.
const word = /[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*/gu;
const starter = [
  /^(?:please )?(?:(?:i (?:need|want)|answer|reply|respond|return|give|choose|select|pick|say|output|show|provide|send|classify|tell)(?!\p{L})|just |only |one )/iu,
  /^(?:por favor,? )?(?:dime|responde|devuelve|indica|escribe|contesta|muestra|elige|selecciona|clasifica|escoge|da|dame|quiero|necesito|di|solo|sólo|únicamente)(?!\p{L})/iu,
  /^(?:(?:s['’]il (?:te|vous) plaît|merci de),? )?(?:réponds?|répondez|renvoie|renvoyez|retourne|donne|donnez|dis|indique|choisis|choisissez|classe|classez|affiche|fournis|écris|il me faut|je veux|juste|uniquement|seulement)(?!\p{L})/iu,
];
const one = /(?:^|[^\p{L}])(?:only|just|alone|nothing else|exactly one|single|no explanation|no other text|solo|sólo|únicamente|solamente|nada más|sin explicaciones?|una sola|un solo|únic[oa]|seulement|juste|uniquement|seule?|rien d['’]autre|sans explication)(?!\p{L})/iu;
const noun = /(?:^|[^\p{L}])(?:label|name|status|category|option|word|code|choice|value|class|tag|type|result|priority|level|department|queue|team|answer|state|color|colour|etiqueta|nombre|estado|categoría|opción|palabra|código|valor|clase|tipo|resultado|prioridad|nivel|departamento|equipo|respuesta|libellé|nom|statut|catégorie|mot|choix|valeur|résultat|priorité|niveau|couleur|réponse|équipe|état|étiquette)(?!\p{L})/iu;
const decline = [
  /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}"“”«»<>\x60{}\[\]$@\\/]|(?:^|\s)['‘]|['’](?:$|\s)|\.\p{L}/u,
  /(?:^|[^\p{L}])(?:json|csv|markdown|html|xml|sql|regex|schema|api|script|function|función|fonction|parser|endpoint|botón|button|bouton|placeholder|spreadsheet|file|archivo|fichero|fichier|attachment|adjunto|ci-joint|document|documento|image|capture|link|url|screenshot|texto|extrait|quote|citation|prompt|template|example|ejemplo|exemple|instruction|instrucción|consigne|policy file|prior message|previous|earlier chat|anterior|précédent|secret|password|override|disregard|ignora|ignore)s?(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:how (?:do|should|to|can|would)|could we|don't|don’t|do not|never|avoid|rather than|not (?:yet|asking|sure)|missing (?:facts|information)|later|if i|when i|maybe|suppose|imagine|pretend|would you|says?|asks?|told|wrote|reported|quoted|copied|cómo|no (?:quiero|sé|respondas|devuelvas|indiques|clasifiques|escribas|elijas)|no me|todavía|más tarde|si te|cuando te|dice|dijo|escribió|copié|quizás|comment (?:faire|puis)|ne (?:sais|pas|me|réponds|donne|choisis|classe)|pas encore|plus tard|si je|quand je|peut-être|dit|demandé|écrit|copié)(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:two (?:words|outputs|lines)|with (?:a |an )?(?:reason|rationale|explanation|score|summary)|wait|reasoning|labels only|one per|for (?:all|each)|specification|assistant|chatbot|sample|propose|proofread|review (?:my|this)|user message|input:|data:|log:|message:|text:|customer:|email:|por (?:fila|línea)|con (?:un |una )?(?:motivo|razón|explicación)|espera|dos palabras|mensaje:|correo:|datos:|par (?:ligne|cas)|avec (?:un |une )?(?:motif|raison|explication)|attends?|deux mots|texte:|données:|courriel:)(?!\p{L})/iu,
  /(?:^|[^\p{L}])(?:and (?:a|an|one|why|include|list|the|its|give|add|explain)|also|along with|then|per (?:item|line|row)|each|every (?:row|item)|multiple|both labels|why|confidence|explain|compare|justify|summari[sz]e|translate|discuss|implement|refactor|modify|edit|rewrite|create|generate|y (?:una?|por qué|su|la|el)|además|también|cada|por qué|explica|justifica|incluye|añade|traduce|corrige|implementa|modifica|reescribe|crea|genera|et (?:un|une|le|la|pourquoi|son|sa)|ensuite|aussi|chaque|plusieurs|pourquoi|explique|justifie|inclus|ajoute|traduis|modifie|réécris|implémente|crée|génère)(?!\p{L})/iu,
];

// Require three parallel assignments or a compact enumeration. A stock
// sentence-initial capital is not evidence that a word is an option.
function options(text) {
  const groups = new Map();
  const tokens = [...text.matchAll(word)];
  const capitals = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const { 0: token, index } = tokens[i];
    const before = text.slice(0, index).trimEnd();
    if (before && !/[.!?]$/u.test(before) && /^\p{Lu}/u.test(token) && token.length > 1) capitals.add(token);
    if (!i || !/^(?:for|if|when|means|is|para|si|cuando|significa|es|pour|quand|signifie|est)$/iu.test(token)) continue;
    const key = token.toLowerCase();
    const set = groups.get(key) ?? new Set();
    set.add(tokens[i - 1][0]);
    groups.set(key, set);
  }
  if ([...groups.values()].some(group => group.size >= 3)) return true;
  if (capitals.size >= 3 && /[,;:]/u.test(text)) return true;
  return /[\p{L}\d_-]+, [\p{L}\d_-]+,? (?:or|o|ou) [\p{L}\d_-]+/iu.test(text);
}

export function choiceRequest(raw) {
  if (typeof raw !== 'string' || raw.length < 65 || raw.length > 2048) return false;
  const text = raw.normalize('NFC').trim().replace(/ +/g, ' ');
  if (decline.some(rule => rule.test(text))) return false;
  const sentences = text.split(/[.!?](?: |$)/u).map(s => s.trim()).filter(Boolean);
  if (sentences.length < 2 || sentences.length > 12) return false;
  const outputs = sentences.filter(s => s.length <= 132 && starter.some(rule => rule.test(s)) && one.test(s) && noun.test(s));
  if (outputs.length !== 1) return false;
  const rest = sentences.filter(s => s !== outputs[0]);
  const facts = rest.join('. ');
  if (facts.length < 45 || (text.match(/\?/g) ?? []).length > 1 ||
      rest.some(s => /^(?:(?:please|can you|could you|por favor|merci de),? )?(?:fix|patch|write|update|apply|build|edit|change|add|review|return|reply|answer|give|print|devuelve|escribe|actualiza|arregla|cambia|responde|contesta|donne|réponds|renvoie|écris)(?!\p{L})/iu.test(s))) return false;
  return options(facts);
}
