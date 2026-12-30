import { pathToFileURL } from 'node:url';

// This hint is deliberately independent of the user's text. Recognizing an
// intent never authorizes an action, supplies a command or changes the request.
export const guidance = 'For this repair only, follow project rules and user constraints. Focus on the failing behavior, avoid repeated reads and verify the fix where permitted.';

const filename = /(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:[cm]?[jt]sx?|py|rb|php|go|rs|java|kts?|scala|swift|cs|[ch](?:pp|xx)?|lua|dart|exs?|vue|svelte|css|scss|sql|sh|html)(?![a-z0-9_/-])/giu;
const forbidden = /[\p{C}\p{Zl}\p{Zp}"“”«»<>|;:!？；！\\=]|(?:^|\s)['‘’]|['‘’](?:\s|$)|\.\.|@/u;

// Identify the language from an explicit request for action. Test timing,
// consent, competing deliverables and alternative interpretations in that
// language. A question about a fix or the mere presence of a file won't do.
const en = {
  action: /^(?:(?:in|for|inside) source[, ]+)?(?:(?:can|could|would|will) you |i need you to |i want you to )?(?:please[, ]+)?(?:fix|repair|patch|correct|resolve|debug|address)\b/,
  stop: [
    /\b(?:if|unless|until|once|before|after|first ask|permission|approval|approved|authorize\w*|grant\w*|pending|confirm\w*|consent|review|wait|delay|later|tomorrow|next (?:week|time|month)|when (?:i|we|you|they)|upon|hold|yet|meanwhile|for now|today|future|actually|cancel\w*|stop|maybe|perhaps|might|consider|instead|leave|defer|later|time being|not (?:now|today)|not allowed|revert|don t|do not|not now|never|without (?:touching|editing|saving|writing|changing|modifying)|no (?:edit\w*|changes?|patch|code)|read.only|avoid (?:changing|editing))\b/,
    /\b(?:or|otherwise|both|also|plus|as well|two (?:bugs?|issues?|problems?|things?|errors?|changes?)|another|second (?:bug|issue)|and (?!run\b|retest\b|verify\b|check\b|test\b|keep\b|preserve\b)|then (?!run\b|verify\b|test\b|check\b)|only (?:give|return|respond|say|reply|show|provide))\b/,
    /\b(?:how|what|why|whether|should i|quote\w*|propos\w*|request|task|ticket|says?|comment|copy|translate|tell|write|document\w*|explain\w*|description|discuss|outline|summari[sz]\w*|send|reply|respond|print|provide|generate|plan|note|changelog|suggest\w*|show|draft|compose|extract|classify|categorize|label|email|report|example|instructions?|prompt|snippet|output|implement later|return (?:the|only|a) (?:fix|diff|patch|function|code))\b/,
  ],
};
const es = {
  action: /^(?:(?:en|para) source[, ]+)?(?:(?:por favor|porfa)[, ]+|(?:puedes|podrias) |(?:quiero|necesito) que )?(?:(?:corrig|arregl|solucion|repar)(?:a|e|as|es|ar|alo|ala|elo|ela|en|an)|corregir|corrij[ae]s?|aplica (?:el|la) (?:arreglo|correccion|parche))\b/,
  stop: [
    /\b(?:si|solo|solamente|unicamente|revisa|permiso|aproba\w*|autoriz\w*|aprob\w*|pendiente|confirm\w*|visto bueno|luz verde|aviso|todavia|despues|primero|mas tarde|luego|antes|aun|manana|semana|proxim\w*|hasta|por ahora|espera\b|esperate|por si|en cuanto|cuando (?:te|yo|se|teng\w*|termin\w*|pued\w*)|nunca|no (?:hagas?|edites?|modifiques?|toques?|lo |cambies?|guardes?|apliques?|corrijas?|arregles?)|sin (?:editar|modificar|cambiar|tocar|guardar)|cancel\w*|dejalo|dejala|retiro|olvida|quizas?|mejor|tal vez|pero|deten\w*)\b/,
    /\b(?:o|tambien|amb\w*|ademas|dos (?:errores|cosas|fallos|problemas|cambios)|otro (?:error|fallo)|y (?!ejecuta\b|prueba\b|verifica\b|conserva\b|manten\b|vuelve a\b|comprueba\b|corre\b))\b/,
    /\b(?:como hacerlo|explica\w*|dime|describe|informa|texto|redact\w*|muestra\w*|escribe|lista|responde\w*|devuelve|respuesta|document\w*|instruccion\w*|tradu\w*|frase|ejemplo|mensaje para|correo|plan|propon\w*|sugier\w*|revisa\w*|analiza|clasifi\w*|etiqueta|extrae\w*|resume\w*|genera|prepara|envia|ticket|solicitud)\b/,
  ],
};
const fr = {
  action: /^(?:(?:dans|sur|pour) source[, ]+)?(?:(?:merci de|veuillez|s il te plait|s il vous plait|peux-tu|pouvez-vous|il faut)[, ]+)?(?:(?:corrig|repar|regl|rectifi)(?:e|ez|er)|resous|resolvez|resoudre|applique (?:le correctif|la correction))\b/,
  stop: [
    /\b(?:si|ne|n (?:edite|applique|ecris|enregistre)|pas (?:encore|maintenant|avant|de (?:correction|changement|modification))|jamais|sans (?:toucher|modifier|editer|ecrire|changer)|uniquement|seulement|attends?|attendez|attente|en attendant|des que|annule\w*|laisse\w*|finalement|en fait|pour le moment|plutot|apres (?:la|le|mon|ma|que|l|validation)|avant de|plus tard|demain|semaine|prochain\w*|lorsque|quand (?:j|tu|nous|vous|le client)|autorisation|approbation|accord|feu vert|validation de|confirme\w*|a condition|mais|surtout|ailleurs|stop)\b/,
    /\b(?:ou|aussi|a la fois|ainsi que|egalement|deux (?:erreurs|choses|bugs|problemes|changements)|autre (?:erreur|bug)|puis (?!test|lance|verifie|execute)|et (?!test|lance|verifie|execute|conserve|garde|relance))\b/,
    /\b(?:comment|pourquoi|explique\w*|decri\w*|dis moi|donne\w*|exemple|repond\w*|repons\w*|renvoi\w*|propo[sz]\w*|avis|resume\w*|redige\w*|document\w*|plan|revue|analyse|montre\w*|ecris|consigne|demande|phrase|tradui\w*|classe\w*|extrai\w*|ticket|courriel|message pour|annonce|genere|fournis)\b/,
  ],
};

function japanese(text) {
  if (/[「」『』]|(?:後で|あとで|次回|までに|てから|完了|終わっ|来週|来月|明日|週末|今度|予定|保留|以降|次第|後ほど|後に|後、|条件|限り|場合のみ|もし|なら|たら|れば|許可|承認|確認後|同意|合意|了承|判断|待っ|ただし|先に|その前|今は|いったん|一旦|かどうか|可能|まだ|取り消|やっぱり|中止|停止して|やめ|不要|しないで|せずに|ないでください|直さな|触ら|禁止|だけ|のみ|案を|提案|修正案|方法|手順|教えて|知らせて|報告|文面|記事|書いて|作って|作成|のお知らせ|連絡|両方|二つ|2つ|２つ|二件|2件|ついで|さらに|別の|または|も直|も修正|という|依頼|例文|指示|要約|説明|翻訳|引用|分類|ラベル|抽出|回答|返答|レビュー|調査|検討|計画|方針|出力して)/u.test(text)) return false;
  return /(?:直して|修正して|修正をお願いし|解消して|修正し|直し)(?:ください|下さい|ほしいです|ほしい|ます|もらえますか)?(?:$|[。、])/u.test(text);
}

export function selected(text) {
  if (typeof text !== 'string' || !text.isWellFormed() || text.length > 512 || forbidden.test(text)) return false;
  const files = [...text.matchAll(filename)];
  if (files.length !== 1) return false;
  const { index, 0: name } = files[0];
  if (/[.\/~]$/.test(text.slice(0, index)) || /^\.[a-z0-9]/i.test(text.slice(index + name.length))) return false;
  if (text.includes('\x60') && (!text.includes('\x60' + name + '\x60') || text.split('\x60').length !== 3)) return false;
  const body = text.replace(name, ' SOURCE ').replaceAll('\x60', '').trim();
  if (/[a-z0-9_-]+\.[a-z]{1,10}\b/i.test(body) || /\b(?:json|yaml|markdown|ignore|system|deploy|commit|push|upload|install|publish|delete|pull request)\b/i.test(body)) return false;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(body)) return japanese(body);
  const normal = body.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, ' ').replace(/\s+/gu, ' ').trim();
  if (/[?¿]/.test(normal) && !/^(?:can you|could you|would you|peux-tu|pouvez-vous|¿?(?:puedes|podrias))\b[^?]+\?$/.test(normal)) return false;
  const sentences = normal.replace(/^[¿]/, '').split(/[.?] */u).filter(Boolean);
  if (!sentences.length || sentences.length > 3) return false;
  const candidates = [en, es, fr].filter(lang => sentences.some(s => lang.action.test(s)));
  return candidates.length > 0 && candidates.every(({ action, stop }) =>
    sentences.filter(s => action.test(s)).length === 1 && !stop.some(r => r.test(normal)));
}

export function submit(event) {
  if (event?.hook_event_name !== 'UserPromptSubmit' || !selected(event.prompt)) return null;
  return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: guidance } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const chunks = [];
    let size = 0;
    for await (const b of process.stdin) {
      if ((size += b.length) > 65536) break;
      chunks.push(b);
    }
    if (size && size <= 65536) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
      const reply = submit(JSON.parse(text));
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
    }
  } catch {
    // Invalid input leaves the original turn untouched.
  }
}
