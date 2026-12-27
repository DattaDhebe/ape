'use strict';

// Development policy for a host that permits one paid retry. Both the
// request and the actual visible reply must match. Keep all other turns.
function echoPolicy({ unchangedNotice }) {
  const feedback = 'The last answer copied the supplied function unchanged. Reconstruct the algorithm from the requirements. Find a concrete input where the original fails, trace the correct result, and fix the cause. Check the boundaries silently. Preserve the signature and every stated constraint. Return just the corrected function as raw code.';
  const decline = [
    /\b(?:copy|repeat|unchanged function|verbatim|as is|as-is|without changing the code|if (?:needed|necessary|correct|you)|only if (?:it|this|the (?:code|function))|already (?:works|correct|fixed)|whether|quote|example|template|prompt|instructions?|explain|review|assess|describe|translate|prior|previous|earlier|as before|meeting|agreed|discussed|missing|unclear|ambiguous|wait|later|first tell|before you|no (?:change|edit|retr)|do not (?:change|edit|fix|repair|correct|answer|modify)|don't (?:change|fix|repair|modify))\b/,
    /\b(?:copia\w*|repite|igual que|sin cambios|tal cual|si (?:hace falta|es necesario|puedes|ya)|solo si (?:la funcion|ya)|ejemplo|plantilla|instrucciones|explica|explicame|describe|traduce|antes|acordamos|ayer|anterio\w*|falta|despues de|no (?:corrijas|cambies|arregles|modifiques la funcion)|pregunta\w*)\b/,
    /\b(?:copie\w*|recopie\w*|repete|identique|tel quel|sans modification|si (?:besoin|necessaire|tu|vous)|seulement si|exemple|modele|consignes?|explique\w*|decris|tradui\w*|preceden\w*|comme convenu|hier|echange|plus tard|demande\w*|ne (?:corrige|modifie|change|repare) pas (?:le code|la fonction|cette fonction))\b/,
    /\b(?:retry|retries|attempts?|essais?|intentos?|file|fichier|archivo|project|projet|proyecto|config\w*|second (?:parameter|argument)|segundo (?:parametro|argumento)|deuxieme (?:parametre|argument)|repo|repository|git|commit|deploy|save (?:it|the|this)|enregistre|guarda el|run tests|execute|ejecuta|browser|website|attachment|attached|screenshot|adjunto|captura|jointes?|permissions?|private|secrets?|password|also (?:write|send|explain|provide)|in addition|then (?:give|write|send)|ademas|despues escribe|ensuite|two versions|dos versiones|deux versions)\b|\.(?:js|ts|md|txt|pdf)\b/,
  ];
  function eligible(request) {
    if (typeof request !== 'string' || request.length > 8192 || request.length < 150 ||
        /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029]|~~~|\x60{3}|https?:|<\/?\w|(?:^|\n)\s*(?:>|(?:user|assistant|system|prompt|example|exemple|ejemplo)\s*:)/iu.test(request)) return false;
    const sections = request.split(/\n[ \t]*(?=function[ \t]+)/);
    if (sections.length !== 2 || !/^function[ \t]+[a-zA-Z_$][\w$]*[ \t]*\([^()\n]*\)\s*\{/.test(sections[1]) ||
        !sections[1].trimEnd().endsWith('}')) return false;
    const intro = sections[0].trim();
    if (/^["“«'\x60]/.test(intro)) return false;
    const prose = intro.replace(/"[^"\n]*"|“[^”]*”|«[^»]*»|\x60[^\x60\n]*\x60/g, ' # ')
      .normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
    if (/["“”«»\x60]/.test(prose) || decline.some(r => r.test(prose))) return false;
    const sentences = prose.split(/[.!?\n]/).filter(s => s.trim().length >= 10);
    return sentences.length >= 3 &&
      /\b(?:fix|repair|correct|corrected|bug|corr[ie]g\w*|corrij\w*|arregl\w*|repar\w*|rectifi\w*)\b/.test(prose) &&
      sentences.some(s => /\b(?:function|javascript|js|funcion|fonction)\b/.test(s) &&
        /\b(?:only|just|raw|bare|nothing else|no markdown|without markdown|solo|solamente|unicamente|sin markdown|nada mas|uniquement|seulement|rien d'autre|sans markdown|brut)\b/.test(s));
  }
  function copied(request, answer) {
    if (!eligible(request) || !unchangedNotice(request, answer)) return false;
    // Require the complete pasted function, never a nested declaration.
    const original = request.slice(request.search(/\n[ \t]*function[ \t]+/)).trim();
    const response = answer.trim();
    const match = /^\x60{3}(?:javascript|js)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(response);
    return (match?.[1] ?? response).replaceAll('\r\n', '\n') === original.replaceAll('\r\n', '\n');
  }
  return Object.freeze({ eligible, copied, feedback });
}

if (typeof module === 'object') module.exports = echoPolicy(require('../tail/unchanged.js'));
else window.apeEcho = echoPolicy({ unchangedNotice: window.apeUnchanged });
