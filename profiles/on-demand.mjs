import { pathToFileURL } from 'node:url';

// This is a hint for the current turn only. It grants no permissions and
// supplies no command, filename, user text, project data or inferred test order.
export const guidance = 'For this repair only, follow project rules and user constraints. Focus on the failing behavior, avoid repeated reads and verify the fix where permitted.';

const source = /(?:[\p{Script=Latin}\d_-]+\/)*[\p{Script=Latin}\d_-]+(?:\.[a-z\d_-]+)*\.(?:[cm]?[jt]sx?|py|rb|php|go|rs|java|kts?|scala|swift|cs|[ch](?:pp|xx)?|lua|dart|exs?|vue|svelte|css|scss|sql|sh|html)(?![\w/-])/giu;
const otherFile = /[\w-]+\.[a-z]{1,8}\b/i;
const action = /^(?:(?:please|por favor|merci de|veuillez|s il te plait|s il vous plait)[ ,]+)?(?:fix|repair|patch|correct|resolve|debug|arregla|corrige|soluciona|repara|corrija|arregle|solucione|corrigez|repare|reparez|resous|resolvez|corriger|reparer)\b/;
const stop = [
  /\b(?:if|unless|pending|wait|until|after approval|later|or|maybe|perhaps|might|consider|propose|suggest|plan|proposal|discuss|draft|review|explain|describe|translate|summari[sz]e|example|prompt|quote|quoted|requested|says?|asked|message|ticket|instead|then|also|plus|both|only|except|otherwise|before|without|skip|not|never|no|don t|can t|stop|cancel|avoid|leave|hold|permission|approval|confirm|ignore|actually|just|read[ -]?only|do nothing|go ahead|send|show|write|give|and (?:change|add|update|create|save|fix|make|include)|return only|respond|reply|print|output|label|classify|extract|json|markdown|diff|snippet|deploy|publish|commit|push|delete|remove|install|run this|command)\b/,
  /\b(?:si|sin|sauf|solo|solamente|unicamente|primero|despues|antes|todavia|aun|hasta|espera|aprobacion|permiso|cuando|podrias|modifiques|explicacion|aplicar|y (?:crea|genera|escribe|haz|prepara|cambia)|quizas?|luego|tarde|manana|nunca|tampoco|evita|deja|deten|cancela|revisa|analiza|explica|prop[oó]n|sugiere|traduc\w*|resum\w*|escribe|texto|ejemplo|mensaje|peticion|responde|devuelve|clasifica|extrae|tambien|ademas|ambos|pero|ahora no|no hagas|sin tocar)\b/,
  /\b(?:ne|n|pas|jamais|sans|surtout|apres|avant|attend\w*|tant|autorisation|accord|approbation|confirmation|permission|demain|ensuite|puis|tard|quand|lorsque|uniquement|seulement|rien|stoppe|annule|laisse|evite|plutot|verifie si|propose|explique|et (?:cree|ecris|fais|prepare|modifie)|analyse|exemple|tradui\w*|resume|redige|citation|reponds?|renvoie|classe|extrait|aussi|egalement|mais|deux fichiers)\b/,
  /(?:ただし|だけ|のみ|まだ|まず|後で|あとで|次に|前に|場合|なら|たら|れば|条件|承認|許可|確認後|待って|不要|しな|しない|せず|せん|禁止|やめ|中止|保留|取り消|触ら|ないで|ずに|変更せ|説明|要約|翻訳|引用|指示文|メッセージ|例文|計画|方針|提案|レビュー|調査|分類|抽出|返答|出力|表示|複数|両方|ついで|さらに|または|も対応)/,
];

export function repairRequest(prompt) {
  if (typeof prompt !== 'string' || prompt.length > 420 || !prompt.isWellFormed() ||
      /[\p{C}\p{Zl}\p{Zp}"“”«»「」『』<>$|;:?!？；！\\=]/u.test(prompt)) return false;
  const text = prompt.trim();
  if (!text || /(?:^|\s)['‘’]|['‘’](?:\s|$)|\.\.|[.!。]\s+[\p{L}\p{N}]/u.test(text)) return false;
  const files = [...text.matchAll(source)];
  if (files.length !== 1) return false;
  const { index: start, 0: file } = files[0];
  const prefix = text.slice(0, start), suffix = text.slice(start + file.length);
  if (/[.\/@~]$/.test(prefix) || /^\.[a-z0-9]/i.test(suffix) ||
      (text.includes('\x60') && !(prefix.endsWith('\x60') && suffix.startsWith('\x60') &&
        text.split('\x60').length === 3))) return false;
  const body = (prefix + ' FILE ' + suffix).replaceAll('\x60', '');
  if (otherFile.test(body) || /[。.] *\S/u.test(body)) return false;
  const plain = body.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim();
  if (stop.some(pattern => pattern.test(plain) || pattern.test(body))) return false;
  // Japanese imperatives normally end a sentence. Use the original spelling,
  // since stripping diacritics also changes kana.
  if (/(?:修正|直|修理|訂正|解消)/u.test(body)) {
    return /(?:直して|修正して|修正をお願いし|解消して)(?:ください|下さい|ます)?[。.]?$/u.test(body.trim());
  }
  return action.test(plain);
}

export function submit(event) {
  if (event?.hook_event_name !== 'UserPromptSubmit' || !repairRequest(event.prompt)) return null;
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
    // Silence leaves the original request in place.
  }
}
