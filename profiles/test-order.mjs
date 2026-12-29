// Offline study. Read the original turn as text only. Never derive a test
// command, a file name, authority or a decision to run a tool from it.
const refusals = [
  // Reported requests, examples and separate assignments.
  /\b(?:quote\w*|translat\w*|wording|verbatim|pasted|hypothet\w*|example|rewrite|pretend|summari[sz]e|draft|tutorial|documentation|classify|extract|imagine|says?|said|asked|suggest|propose|describe|explain|consider|instructions?|prompt|plan|whether|what if|how (?:to|would|can|do)|should i)\b/,
  /\b(?:tradui\w*|tradu\w*|redig\w*|redact\w*|reformul\w*|cit[ae]\w*|expli\w*|ejemplo|exemple|consigne\w*|clasifica\w*|classer|extraire|extrae|resume|resumir|instruccion\w*|supong\w*|imagina\w*|hypothe\w*|hipote\w*|dijo|dice|dit|dicen|pidio|texte|texto|tutorial|borrador de|escribe|ecris|propos\w*)\b/,
  // Cancellations and restrictions can come after the apparent instruction.
  /\b(?:don't|dont|do not|mustn't|never|nothing else|hold off|hold on|cancel\w*|scratch that|wait|until|unless|only if|rather than|instead|skip (?:the|any|all|testing)|avoid|permission|approv\w*|authoriz\w*|go.ahead|maybe|perhaps|later on|tomorrow|pending|no need|leave .* alone|actually|on second thought|ignore (?:that|the request|this)|manual\w*|by hand|dry run)\b/,
  /\b(?:annule|annulation|annulez|attends?|attendez|arrete\w*|olvid\w*|oublie\w*|ignore\w*|mejor no|espera|esperar|esperes|hasta que|si te|si je|si tu|si vous|si es|si se|si puedes|si possible|si c'est|si hace|acuerdo|accord|feu vert|permis\w*|autori[sz]\w*|aprob\w*|confirmacion|visto bueno|manana|demain|plus tard|mas tarde|a la main|a mano|manuel\w*|en fait|finalement|anula\w*|deten\w*|omite\w*|dejalo|deja eso|olvida\w*)\b/,
  /\b(?:no lo hagas|mejor no|not now|hold it|forget (?:that|it)|disregard|never mind|nevermind|no changes|no edits|without permission|leave (?:it|the code|the files) (?:alone|unchanged|untouched)|no (?:toques|edites|modifiques|hagas|cambies)|no quiero|sin (?:lanzar|ejecutar|volver|repetir)|ne (?:le |la |les )?(?:fais|faites|modifie|touche|change|lance)|sans (?:lancer|relancer|executer|refaire)|interdit\w*|limite\w*|sous reserve|permission|assum\w*|conditional\w*|pending|maybe|optional\w*)\b/,
  // No commands, unusual test scopes or named environments.
  /\b(?:npm|pnpm|pytest|cargo|mvn|gradle|jest|vitest|docker|http|https|ci|e2e|ssh|sudo|smoke|integration|integracion|unitari\w*|unitaire\w*|subset|subconjunto|sous-ensemble|production|deploy\w*|deploi\w*|desplieg\w*|other (?:project|repo)|another (?:project|repo)|different (?:project|repo)|separate (?:project|repo)|autre (?:depot|projet)|projet voisin|otr[oa] (?:proyecto|repositorio)|branche|rama|branch|remote|remot[ao])\b/,
  /\b(?:only once|once only|at most|one (?:time|run)|once and|a single (?:run|time)|just once|no more|one pass|une (?:seule )?fois seulement|une seule|un seul|pas plus|au maximum|una sola|una unica|un solo|una vez solamente|como maximo|a lo sumo)\b/,
];

// Reject qualifications within a test or action clause even when the
// qualifier is separated from the trigger by other words.
const qualification = /\b(?:if|not|no|without|only|just|unless|but|specific|selected|related|focused|affected|except|partial|separate|unit|single|already|optional\w*|provided|possibly|might|when allowed|later|si|ni|nunca|sans|sin|jamais|pas|ne|uniquement|seulement|juste|seul\w*|solo|solamente|unicamente|nada mas|excepto|sauf|mais|pero|parte|partie|cible\w*|diferente\w*|distinct\w*|distint\w*|precis\w*|especific\w*)\b|\bn'/;
const action = /\b(?:runs?|running|re-?run\w*|execut\w*|repeat\w*|launch\w*|re-?execut\w*|(?:re)?lanc\w*|(?:re)?pass\w*|(?:re)?fai\w* (?:tourner|passer)|(?:re)?ejecu\w*|(?:re)?lanz\w*|pas(?:a|ar|e|ando)\w*|corr(?:e|er|a|iendo|as|an|es)(?:las|los)?|repit\w*|repet\w*|vuelv\w*|verifi\w*|comprob\w*|comprueb\w*|check\w*)\b/;
const tests = /\b(?:test(?:s| suite)?|suite(?:s|(?: complete)? de (?:tests|pruebas))?|bateria(?: completa)? de pruebas|batterie(?: complete)? de tests|pruebas?)\b/;
const scope = /\b(?:project|repo|repository|whole|full|entire|every|all|complete\w*|projet|depot|tous|toutes|totalite|ensemble|entiere\w*|integral\w*|proyecto|repositorio|todos?|todas?|conjunto|complet\w*|enter[oa]\w*)\b/;
const fix = /\b(?:fix\w*|repair\w*|correct\w*|patch\w*|resolv\w*|adjust\w*|implement\w*|update|modify|restore|change|make (?!sure)|get (?:the|it|those|this|that)|corrig\w*|repar\w*|correc\w*|rectifi\w*|modifi\w*|ajust\w*|regl\w*|retabli\w*|resou\w*|supprim\w*|remet\w*|arregl\w*|solucion\w*|resuelv\w*|cambi\w*|haz que|fais le necessaire|adapt\w*|restaur\w*)\b/;
const failure = /\b(?:fail\w*|error\w*|bug|broken|crash\w*|regression|reproduc\w*|red|break\w*|problem\w*|echou\w*|echec\w*|erreur\w*|plant\w*|cass\w*|rouge\w*|reprodu\w*|fall\w*|roj[oa]\w*|romp\w*|rot[oa]s?|defect\w*|mal)\b/;
const early = /\b(?:before|first|initially|prior to|untouched|unmodified|starting state|start by|avant|d'abord|en l'etat|commenc\w* par|au prealable|antes|primero|para empezar|al principio|de entrada|sin editar|sin cambiar|sin modificar)\b/;
const late = /\b(?:after\w*|finally|finish\w*|then|at the end|final|saved|once the|when (?:done|finished)|apres|ensuite|puis|une fois|enfin|termin\w*|pour finir|derni\w*|enregistr\w*|sauvegard\w*|a la fin|despues|luego|al final|por ultimo|finalmente|tras|una vez|al terminar|guard\w*)\b/;
const again = /\b(?:again|re-?run\w*|repeat\w*|second (?:time|run|pass)|two runs|twice|once more|another pass|relanc\w*|reexecut\w*|repass\w*|refai\w*|repete\w*|de nouveau|a nouveau|seconde fois|deuxieme fois|vuelv\w*|volver|reejecut\w*|repit\w*|repet\w*|otra vez|de nuevo|segunda vez|la segunda|dos veces)\b/;
const repeatedObject = /\b(?:tests?|suites?|them|it|everything|full run|le tout|les memes|les (?:relanc\w*|repass\w*)|la meme|tout|pruebas?|mism[oa]s?|ejecucion|bateria|(?:pas|corr|ejecut|repit|lanz)\w*(?:las|los|la))\b/;

function locate(re, text, from = 0) {
  const pos = text.slice(from).search(re);
  return pos < 0 ? -1 : pos + from;
}

// Preserve offsets across language checks. Names and words are normalized
// only on a comparison copy. The original input never leaves the caller.
export function testOrder(request) {
  if (typeof request !== 'string' || request.length > 2048 || request.length < 15 ||
      /[\p{C}"“”«»‘<>#$@\\|&\x60:[\]{}]|(?:^|\s)['’]|\.\./u.test(request)) return null;
  const text = request.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replaceAll('’',"'").replace(/\s+/g,' ').trim();
  if (/[^a-z\p{N} .,!?'¿¡%();_/-]/u.test(text) || refusals.some(pattern => pattern.test(text))) return null;
  const edit = text.search(fix);
  if (edit < 0) return null;
  const runs = [];
  for (const {0:clause,index} of text.matchAll(/[^.!?;]+/g)) {
    if (!(tests.test(clause) || action.test(clause) || again.test(clause))) continue;
    // A restriction on edits before testing differs from one on tests.
    // Likewise "tell me if any fail" qualifies the report, not the run.
    const guard = clause.replace(/\b(?:sin (?:editar|modificar|cambiar) nada|sans (?:rien )?(?:modifier|changer)|without (?:editing|making changes))\b/g,'')
      .replace(/\b(?:tell me if (?:any|they) fail|dime si (?:alguna falla|ha fallado alguna))\b/g,'');
    if (qualification.test(guard)) return null;
    if (!tests.test(clause)) continue;
    // Require a suite and an instruction in the same sentence. One
    // incidental mention of a failure is not itself an instruction.
    for (const name of clause.matchAll(new RegExp(tests,'g'))) {
      const start = name.index;
      const window = clause.slice(Math.max(0,start-80),start+55);
      if (!scope.test(window) || !action.test(window)) continue;
      const verb = locate(action,clause,Math.max(0,start-80));
      if (verb < 0 || verb > start || runs.at(-1) === index+verb) continue;
      runs.push(index+verb);
    }
  }
  if (!runs.length || runs.length > 2) return null;
  const initial = runs[0];
  const pre = early.test(text);
  const post = late.test(text.slice(initial));
  if (runs.length === 1 && !pre && initial > edit) return 'after';
  if (!failure.test(text) || (!pre && initial > edit)) return null;
  const repeat = locate(again,text,initial+1);
  const referred = repeat >= 0 &&
    repeatedObject.test(text.slice(Math.max(initial,repeat-18),repeat+58));
  const ordered = runs.length === 2 || (referred && (post || (edit > initial && edit < repeat))) ||
    /\b(?:before and after|avant et apres|antes y despues|two runs|twice|dos veces|deux fois)\b/.test(text);
  if (ordered && (post || referred || (edit > initial && edit < runs[1]))) return 'both';
  return null;
}
