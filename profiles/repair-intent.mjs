// Offline intent signal. It does not grant permission, return a command or
// choose a file. Keep the original request intact regardless of the result.
const languages = [
  {
    // English
    guard: /\b(?:if|only|no|not|should|later|just|single|specific|selected|focused|affected|different|other|another|separate|second project|unit|unless|related|instead|but|when permitted|already|could also|prefer|whether|except|maybe|please wait|elsewhere|part of)\b/,
    repair: /\b(?:fix|repair|correct|patch|resolve|adjust|update|change|modify|amend|implement|restore|apply the fix)\b/g,
    execute: /\b(?:run|rerun|re-run|execute|repeat|running|launch|kick off)\b/g,
    suite: /\b(?:tests|(?:(?:test|project|full|entire|whole|complete) )+suite|suite of tests|test set|suite)\b/g,
    scope: /\b(?:project|repository|repo|full|entire|all|whole|complete|every|suite)\b/,
    failure: /\b(?:fail\w*|red|breaks?|broken|reproduce\w*|regression)\b/,
    before: /\b(?:before|first|initially|to begin|to start|up front|at the start|prior to|unmodified|starting state)\b/g,
    after: /\b(?:after\w*|finally|at the end|last|then|once (?:fixed|saved|the fix|you(?:'ve| have) (?:saved|fixed))|on the (?:saved|fixed|updated)|finish by)\b/g,
    repeatSuite: /\b(?:rerun|re-run|repeat|run) (?:them|it|the same suite|the suite)(?: again)?\b/g,
    again: /\b(?:again|re-?run|repeat|second time|once more)\b/g,
    veto: /\b(?:dont|without (?:running|tests|testing|executing|editing)|never|skip|avoid|except|instead|unless|until|wait|can i|maybe|perhaps|might|consider|provided|as long as|when i|permission|approv\w*|before i|cancel\w*|restricted|hold off|stop (?:here|now|the tests)|manual\w*|explicit\w*|another project|other project|different project|separate project|subset|integration|e2e|smoke|explain|write|quote\w*|copy|message|document\w*|translate|rewrite|pasted|wording|classify|extract|imagine|hypothetical|example|review|suggest|draft|recommend|says?|said|asked|instructions?|plan|tomorrow|remote|deploy|push|publish|install|send)\b/,
  },
  {
    // French
    guard: /\b(?:si|ne|non|pas|jamais|aucun\w*|juste|partie|distance|uniquement|seulement|autre\w*|limite\w*|deja|mais|sauf|specifiqu\w*|seul\w*)\b/,
    repair: /\b(?:corrig(?:e|ez|er|eons)|repar(?:e|ez|er)|rectifi(?:e|ez|er)|modifi(?:e|ez|er)|ajust(?:e|ez|er)|regl(?:e|ez|er)|resou(?:s|dre)|resolvez|appliqu(?:e|ez|er)|mets? a jour|mettez a jour|retabli[rs]|fais en sorte)\b/g,
    execute: /\b(?:(?:re)?lanc(?:e|ez|er|ant)|(?:re)?execut(?:e|ez|er|ant)|(?:re)?pass(?:e|ez|er|ant)|refai(?:s|tes|re)|fai(?:s|tes|re)|repete\w*|jou(?:e|ez|er)|demarr\w*)\b/g,
    suite: /\b(?:tests|suite(?: complete)? de tests|batterie de tests|suite (?:complete|du projet)|jeu de tests|suite)\b/g,
    scope: /\b(?:projet|depot|tous|toutes|tout|ensemble|totalite|complet\w*|integral\w*|suite|batterie)\b/,
    failure: /\b(?:echou\w*|echec\w*|rouge\w*|plant\w*|cass\w*|reprodui\w*|reprodu\w*|rate\w*|regression)\b/,
    before: /\b(?:avant|abord|premier lieu|commenc\w*|initialement|au depart|au debut|premiere fois)\b/g,
    after: /\b(?:apres|ensuite|puis|une fois|enfin|termine\w*|final\w*|pour finir|a la fin|sur la version)\b/g,
    repeatSuite: /\b(?:(?:les |la )(?:relanc\w*|reexecut\w*|repass\w*|refai\w*)|(?:relanc\w*|reexecut\w*|repass\w*|refai\w*)-les)\b/g,
    again: /\b(?:relanc\w*|reexecut\w*|repass\w*|refai\w*|repete\w*|de nouveau|nouveau|seconde fois|deuxieme fois|meme suite)\b/g,
    veto: /\b(?:sans (?:lancer|executer|tests)|ne (?:pas|fais|lance|touche|change)|pas de (?:tests|modifications|changements)|sauf|sous reserve|peut etre|peut-etre|faudrait|attend\w*|accord|permi\w*|autoris\w*|annul\w*|arrete\w*|oublie\w*|ignore\w*|limite\w*|manuel\w*|autre projet|autre depot|separement|sous-ensemble|cible\w*|unitaire\w*|integration|concern\w*|expliqu\w*|ecri\w*|cit\w*|copi\w*|message|document\w*|tradui\w*|reformul\w*|class\w*|extrai\w*|exemple|consigne\w*|redig\w*|propos\w*|decrit\w*|demande|dit|plus tard|demain|deploi\w*|publi\w*|install\w*)\b|(?:^| )n'(?:execut|edite|applique|enregistre|effectue)/,
  },
  {
    // Spanish
    guard: /\b(?:si|no|ni|distint\w*|solo|unicamente|otra (?:rama|carpeta)|algunas?|solamente|sol[oa]s?|parte|pero|solo si|excepto|ya se)\b/,
    repair: /\b(?:corrig(?:e|es|elo|ela)|corregir|corri(?:ja|jan)|arregl(?:a|e|en|ar|alo|ala)|repar(?:a|e|en|ar|alo|ala)|solucion(?:a|e|en|ar)|ajust(?:a|e|ar)|modifica\w*|cambia\w*|resuelv\w*|resolver|aplica\w*|restaur\w*|haz que)\b/g,
    execute: /\b(?:(?:re)?ejecut\w*|pasa|pasar|pas[eo]|(?:re)?lanz\w*|corr(?:e|er|iendo|a|an)|repite\w*|repetir|inicia\w*|haz|haga)\b/g,
    suite: /\b(?:pruebas|tests|suite (?:completa|del proyecto)|bateria de pruebas|suite)\b/g,
    scope: /\b(?:proyecto|repositorio|repo|todas?|todos?|enter\w*|conjunto|complet\w*|integral\w*|suite|bateria)\b/,
    failure: /\b(?:fall\w*|roj[oa]s?|romp\w*|rot[oa]s?|reproduc\w*|error\w*|regresion)\b/,
    before: /\b(?:antes|primero|inicial\w*|al principio|para empezar|empieza|primera vez)\b/g,
    after: /\b(?:despues|luego|al final|por ultimo|finalmente|tras|una vez|al terminar|termina\w*|al guardar|con el cambio|sobre la version)\b/g,
    repeatSuite: /\b(?:vuelv\w* a (?:ejecutar|pasar|correr|lanzar)las|(?:repit\w*|ejecuta\w*|pas\w*|corr\w*|lanz\w*)las)\b/g,
    again: /\b(?:vuelve\w*|volver|vuelva\w*|reejecut\w*|repite\w*|repetir|otra vez|de nuevo|segunda vez|mismas)\b/g,
    veto: /\b(?:nunca|sin (?:ejecutar|correr|pruebas)|no (?:hay que|edites|quiero|modifiques|corrijas|cambies)|excepto|salvo|hasta|quiza\w*|puede que|espera\w*|permis\w*|aprueb\w*|autoriz\w*|confirmacion|cancel\w*|deten\w*|olvida\w*|ignora\w*|limita\w*|manual\w*|otr[oa]s? (?:proyecto|repositorio|carpeta|rama)|aparte|subconjunto|especific\w*|unitari\w*|integracion|afectad\w*|relacionad\w*|explica\w*|escribe\w*|cita\w*|copia\w*|mensaje|document\w*|tradu\w*|reescrib\w*|clasifica|clasificar|extrae|extraer|ejemplo|instruccion\w*|redact\w*|prop\w*|dice|dijo|pidio|mas tarde|manana|remot\w*|desplieg\w*|publica\w*|instala\w*)\b/,
  },
];

const positions = (text, pattern) => [...text.matchAll(pattern)].map(m => m.index);

function classify(text, terms) {
  if (terms.veto.test(text)) return null;
  const edits = positions(text, terms.repair);
  const runs = positions(text, terms.execute);
  if (!edits.length || !runs.length) return null;
  const subjects = positions(text, terms.suite);
  if (!subjects.length || subjects.length > 2) return null;
  const tests = subjects.map(i => {
    const start = runs.findLast(j => j < i && i-j <= 64 && !/[.!?]/.test(text.slice(j,i)));
    if (start === undefined) return null;
    const prefix = text.slice(0,start).split(/[.!?]/).at(-1);
    const directive = text.slice(start).split(/[.!?]/,1)[0];
    if (terms.guard.test(prefix + directive)) return null;
    return { start, scoped:terms.scope.test(directive.split(',',1)[0]) };
  });
  if (tests.some(t => !t) || !tests[0].scoped) return null;
  const first = tests[0].start;
  const pre = positions(text, terms.before);
  const post = positions(text, terms.after);
  const repeats = positions(text, terms.again);
  const edit = edits.find(i => i > first);
  const earlierEdit = edits.some(i => i < first);
  if (tests.length === 1 && !pre.length && earlierEdit) {
    // A separate directive following the repair, or explicit final ordering.
    return post.length || /[.!?,]|\b(?:and|et|y)\b/.test(text.slice(edits[0],first)) ? 'after' : null;
  }
  // Both checkpoints need separate evidence. A pronoun can refer back to
  // the first suite only when the request explicitly repeats the action.
  if (edit === undefined || !terms.failure.test(text.slice(0,edit))) return null;
  const second = tests[1]?.start ?? positions(text,terms.repeatSuite).find(i => i > edit);
  if (second === undefined || second <= edit) return null;
  if (!pre.some(i => i < edit) && (earlierEdit || !post.some(i => i > first))) return null;
  if (tests[1] && !tests[1].scoped && !repeats.some(i => i > edit)) return null;
  if (terms.guard.test(text.slice(second).split(/[.!?]/,1)[0])) return null;
  return 'both';
}

export function repairIntent(request) {
  if (typeof request !== 'string' || request.length > 2048 || request.length < 15 ||
      /[\p{C}"“”«»‘<>#$@\\|&\x60:[\]{}]|(?:^|\s)['’]|\.\./u.test(request)) return null;
  const text = request.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replaceAll('’',"'").replace(/\s+/g,' ').trim();
  if (/[^a-z0-9 .,!?'¿¡()_/-]|\b(?:npm|pnpm|yarn test|pytest|cargo|mvn|gradle|jest|vitest|docker|http|https|ci|e2e|ssh|sudo)\b/.test(text)) return null;
  // Do not promote reported speech, constrained checks, or a withdrawn
  // instruction in another language. These signals apply to the entire turn.
  if (/\b(?:if permitted|if possible|if allowed|pending|when allowed|not yet|only once|once only|by hand|do nothing|scratch that|hold on|cancel\w*|instead|don't|mustn't|do not|never|ignore (?:that|this|my|the request)|annul\w*|sans autorisation|une seule fois|a la main|attends|n'execut\w*|ne lance\w*|si possible|si puedes|si se puede|una sola vez|a mano|no ejecutes|no hagas|no corras|no lances|mejor no|no lo hagas|no cambies|en lugar de|sin permiso|sin autorizacion|pretend|quoted|quotation|hypothet\w*|hypotet\w*|simulation|simula\w*)\b/.test(text)) return null;
  const answers = languages.map(t => classify(text,t)).filter(Boolean);
  return answers.length === 1 ? answers[0] : null;
}
