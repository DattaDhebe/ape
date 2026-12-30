import { pathToFileURL } from 'node:url';

// The local hook neither interprets file contents nor grants authority.
// It can offer one invariant, conditional hint. It never copies user text.
export const guidance = 'For this repair only, follow project rules and user constraints. Focus on the failing behavior, avoid repeated reads and verify the fix where permitted.';

const file = /(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:[cm]?[jt]sx?|py|rb|php|go|rs|java|kts?|scala|swift|cs|[ch](?:pp|xx)?|lua|dart|exs?|vue|svelte|css|scss|sql|sh|html)(?![a-z0-9_/-])/giu;
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’]/g, ' ').replace(/\s+/gu, ' ').trim();

// Look for an independent imperative, possibly after a description of the bug
// or a locative phrase. A file appearing in a request isn't enough.
const imperative = /^(?:(?:in|en|dans|sur|for) source[, ]+)?(?:(?:please|por favor|merci de|veuillez|s il te plait|s il vous plait)[, ]+)?(?:fix|repair|patch|correct|resolve|debug|update|change|arregla(?:lo|la)?|corrige(?:lo|la)?|soluciona(?:lo|la)?|repara|corrija|arregle|solucione|modifica|cambia|corrigez|repare|reparez|regle|reglez|resous|resolvez|corriger|reparer|modifie|rectifie)\b/;
const generic = /\b(?:update|change|modifica|cambia|modifie)\b/;
const defect = /\b(?:bug|fix|error|wrong|incorrect|broken|fails?|crash\w*|missing|fallo|corr[ie]\w*|erreur|plante|probleme|defaut)\b/;
const japanese = /(?:直して|修正して|修正をお願いし|修正し|解消して|直し|直すようにして)(?:ください|下さい|ほしいです|ほしい|もらいたいです|ます)?(?:$|[。、])/u;

// Veto risk across the whole request, including later revocations. Keep
// Japanese intact: stripping combining marks changes kana and negation.
const defer = [
  /\b(?:if|unless|until|once (?:we|you|the|i)|pending|whether|when (?:we|they|i|you)|as soon as|next|postpone|revert|keep (?:this|it) unchanged|approval|monday|tuesday|wednesday|thursday|friday|saturday|sunday|approve\w*|permission|allow\w*|authorized|authori[sz]ation|after (?:the|i|my|we|you)|later|next (?:week|time|month)|tomorrow|tonight|wait|first (?:tell|ask)|hold|instead[,]? (?:do|tell|show)|before (?:you|editing)|actually|scratch|revoke\w*|cancel\w*|leave (?:it|the file|this)|not yet|for now|don t|do not|never|no (?:changes?|edits?|patch|writing|code|modifications?)|without (?:touching|editing|writing|modifying|saving)|only (?:after|when|if)|or|maybe|perhaps|might|unsure|consider|decide|read.only)\b/,
  /\b(?:si|solo|unicamente|solamente|no (?:lo |la )?(?:toques?|cambies?|hagas?|edites?|modifiques?|corrijas?|arregles?|guardes?|apliques?)|todavia|despues|primero|mas tarde|luego|antes de (?:editar|tocar|cambiar|modificar)|espera\w*|permiso|permit\w*|aprob\w*|autoriz\w*|hasta|pendiente|retiro|cancela\w*|por ahora|manana|semana|al terminar|ya no|no edites|acuerdo|por favor no|tal vez|quizas?|cuando (?:yo|te|se|teng\w*|termin\w*|pued\w*)|nunca|sin (?:tocar|editar|modificar|guardar|cambiar)|deja\w*|o)\b/,
  /\b(?:ne|ni|pas|jamais|sans (?:toucher|modifier|editer|ecrire|changer)|uniquement|seulement|attend\w*|annule\w*|laisse\w*|finalement|en fait|pour le moment|maintenant non|semaine|pr[eo]vu|plutot|apres (?:la|le|mon|ma|que|l|validation)|avant de|plus tard|demain|prochain\w*|lorsque|quand (?:j|tu|nous|vous|le client)|autorisation|approbation|accord|validation de|valide\w* par|confirme\w*|feu vert|ou)\b/,
];
const separateTask = [
  /\b(?:request|prompt|ticket|issue (?:says|reads)|says?|asked|example|quote\w*|explain\w*|discuss|respond|reply|tell|list|readme|output|markdown|json|classify|categorize|report|draft|document\w*|summary|summari[sz]e|extraction|extract|label|translate|rewrite|announce\w*|email|plan|review|suggest|propos\w*|show|give|print|provide|advice|snippet|also|as well|send|generate|make a|prepare|create|return only|return the (?:fixed|corrected)|then (?!test|run|check|verify)|and (?:also|create|add|send|make|write|update|change|fix|edit)|separately|commit|push|deploy|install)\b/,
  /\b(?:instruccion\w*|texto|frase|ejemplo|tradu\w*|etiqueta|clasifi\w*|extra\w*|explica\w*|describe|dime|mensaje para|respuesta|devuelve|responde|document\w*|plan|analiza|revisa|propon\w*|sugier\w*|responde\w*|resume\w*|redact\w*|muestra\w*|tambien|ademas|y (?:escribe|arregla|crea|genera|prepara|modifica|actualiza|envia))\b/,
  /\b(?:consigne|exemple|demande|phrase|tradui\w*|classe\w*|extrai\w*|expliqu\w*|decri\w*|dis moi|repons\w*|renvoi\w*|propo[sz]\w*|resume\w*|redige\w*|avis|montre\w*|ecris|ensuite (?!test|lance|execute)|ainsi que|egalement|aussi|et (?:donne|explique|raconte|fais|corrige|cree|mets|prepare|modifie|envoie|fournis))\b/,
];
const jpStop = /(?:だけ|のみ|まだ|後で|あとで|後に|まで|からで|てから|終わっ|済ん|次回|明日|来週|来月|今度|予定|以降|完了|が出|レビュー|終え|後ほど|将来|場合|なら|たら|れば|条件|承認|許可|合意|了承|確認後|待って|不要|修正しな|編集しな|変更しな|直さな|せず|禁止|やめ|やっぱり|中止|保留|取り消|触ら|ずに|説明|要約|翻訳|訳し|引用|という|指示|例文|計画|方針|提案|レビュー|調査|分類|抽出|回答|返答|書いて|作成|教えて|出力して|両方|ついで|さらに|または|も対応|依頼|もし|別途|ラベル|案内|文面|通知文|記事|お知らせ|追記|作って|送って|報告|文章|メモ)/u;

export function repairClause(text) {
  if (typeof text !== 'string' || text.length > 512 || !text.isWellFormed() ||
      /[\p{C}\p{Zl}\p{Zp}"“”«»「」『』<>$|;:?!？；！\\=]/u.test(text) ||
      /(?:^|\s)['‘’]|['‘’](?:\s|$)|\.\.|@|:\/\//u.test(text)) return false;
  const paths = [...text.matchAll(file)];
  if (paths.length !== 1) return false;
  const { index, 0: path } = paths[0];
  if (/[.\/~]$/.test(text.slice(0, index)) || /^\.[a-z0-9]/i.test(text.slice(index + path.length))) return false;
  if (text.includes('\x60') && (!text.includes('\x60' + path + '\x60') || text.split('\x60').length !== 3)) return false;
  const body = text.replace(path, ' SOURCE ').replaceAll('\x60', '').trim();
  if (/[a-z0-9_-]+\.[a-z]{1,10}\b/i.test(body) || jpStop.test(body)) return false;
  const normal = fold(body);
  if ([...defer, ...separateTask].some(re => re.test(normal))) return false;
  const parts = normal.split(/[。.] */u).filter(Boolean);
  if (!parts.length || parts.length > 3) return false;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(body)) return japanese.test(body);
  const actions = parts.filter(s => imperative.test(s));
  return actions.length === 1 && (!generic.test(actions[0]) || defect.test(normal));
}

export function submit(event) {
  if (event?.hook_event_name !== 'UserPromptSubmit' || !repairClause(event.prompt)) return null;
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
