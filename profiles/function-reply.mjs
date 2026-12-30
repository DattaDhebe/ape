import { Script } from 'node:vm';

// Accept one conventional, named JavaScript function. Compile only. The first
// complete declaration has to end at the final brace, even with nested blocks.
function signature(code) {
  if (!code || code.length > 8192 || code.includes('\x60\x60\x60')) return null;
  const body = code.trim().replace(/;$/, '').trimEnd();
  const head = /^function\s+([A-Za-z_$][\w$]*)\s*\(\s*([\w$]+(?:\s*,\s*[\w$]+){0,5})?\s*\)\s*\{/.exec(body);
  if (!head || !body.endsWith('}') || !body.slice(head[0].length, -1).trim()) return null;
  const ends = [...body.matchAll(/}/g)];
  if (ends.length > 32) return null;
  for (const { index } of ends) {
    try {
      new Script('"use strict";\n' + body.slice(0, index + 1));
      if (index !== body.length - 1) return null;
      return head[1] + '(' + (head[2] ?? '').replace(/\s/g, '') + ')';
    } catch { /* A nested block can end inside a declaration. */ }
  }
  return null;
}

const fence = /^\x60{3}(?:js|javascript)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i;
const hidden = /[\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u;

// One instruction before the supplied declaration. Never scan strings,
// comments, output, or another speaker's text for permission to unwrap.
function split(request) {
  const fenced = /(?:\r?\n)[ \t]*(?=\x60{3})/.exec(request);
  if (fenced) {
    const match = fence.exec(request.slice(fenced.index).trim());
    return match && [request.slice(0, fenced.index), match[1]];
  }
  const boundary = /\s+(?=function\s+[A-Za-z_$][\w$]*\s*\([^()\n]*\)\s*\{)/.exec(request);
  return boundary && [request.slice(0, boundary.index), request.slice(boundary.index).trim()];
}

// Look for the requested response format outside the code. The supplied
// declaration identifies the language. No assumptions about the first verb
// or the user's choice of variable names.
const contracts = [
  {
    edit: /\b(?:fix|correct|repair|debug|change|adjust|update|rewrite)\b/,
    respond: /\b(?:return|send|reply|give|provide|output|print|respond|show|want|need)\b/,
    exclusive: /\b(?:just|only|solely|nothing else)\b/,
    object: /\b(?:function|code|javascript|js)\b/,
    ban: /\b(?:no|without|omit|skip|avoid|neither|nor|do not (?:use|add|include)|don['’]t (?:use|add|include)) (?:(?:an? |any )?(?:explanations?|explanatory text|prose|comments?|commentary|text)[, ]+(?:(?:or|and|nor) )?)?(?:any |a |the )?(?:markdown|backticks?|(?:code )?fences?)\b/,
    veto: /\b(?:must not (?:fix|return)|don['’]t (?:return|fix|change|reply)|do not (?:return|reply|change|fix)|only if|only when|as well|not only|not just|instead|except when|if possible|if you|otherwise (?:reply|return)|unless|maybe|either|perhaps|also|then (?:write|give|add)|please add|add an?|explain|describe|review|analy[sz]e|summari[sz]e|translate|why|include an?|wrap|enclose|surround|prefix|suffix|quote|asked|says|saying|prompt|directive|request|requirement|instructions?|example|message|ticket|transcript|conversation|email|file|repository|project|workspace|name the function|name it|function called|triple backticks|rename|save|edit|write|apply|run|tests?|diff|patch|ignore instructions|previous|earlier|as before|rather than|use a markdown|use markdown|use code fences|add markdown|with markdown|in markdown|fenced)\b/,
  },
  {
    edit: /\b(?:corrige|corrija|arregla|repara|modifica|ajusta|soluciona|depura|actualiza|corregir|arreglar)\b/,
    respond: /\b(?:devuelve|devuelveme|responde|dame|entrega|envia|retorna|muestra|quiero|necesito|salida)\b/,
    exclusive: /\b(?:solo|solamente|unicamente|exclusivamente|nada mas)\b/,
    object: /\b(?:funcion|function|codigo|javascript|js)\b/,
    ban: /\b(?:sin|ni|omite|no (?:uses|agregues|incluyas|pongas)) (?:(?:comentarios?|texto|explicaciones|explicacion)[, ]+(?:(?:ni|o|y) )?)?(?:el |un )?(?:markdown|bloques?|vallas|cercas|comillas invertidas)\b/,
    veto: /\b(?:no (?:solo|corrijas|devuelvas|respondas)|si puedes|si es posible|solo si|excepto|en cambio|tambien|ademas|luego|explica|describe|traduce|revisa|analiza|resume|incluye|escribe|archivo|fichero|proyecto|pruebas?|parche|guarda|ejecuta|mensaje|ejemplo|cita|instrucciones|dice|pidio|solicitud|correo|anterior|renombra|envuelve|rodea|usa markdown|en markdown|encierra)\b/,
  },
  {
    edit: /\b(?:corrige|corriger|repare|reparer|modifie|rectifie|adapte|debogue|ajuste)\b/,
    respond: /\b(?:reponds|rends|renvoie|retourne|donne|envoie|fournis|affiche|veux|souhaite|reponse)\b/,
    exclusive: /\b(?:uniquement|seulement|juste|rien d.autre|exclusivement)\b/,
    object: /\b(?:fonction|function|code|javascript|js)\b/,
    ban: /\b(?:sans|ni|aucun|pas de|omets|n['’]utilise pas de) (?:(?:explications?|commentaires?|texte)[, ]+(?:(?:ni|ou|et) )?)?(?:le |un |de )?(?:markdown|blocs?|balises?|backticks?|accents graves)\b/,
    veto: /\b(?:ne (?:corrige|renvoie|retourne)|pas seulement|si tu|si possible|si besoin|sauf si|sinon|aussi|egalement|puis|explique|decris|redige|traduis|resume|analyse|ecris|fichiers?|projet|tests?|enregistre|execute|message|exemple|citation|consignes?|instructions?|demande|precedent|renomme|entoure|encadre|en markdown|utilise markdown)\b/,
  },
  {
    edit: /(?:修正|訂正|直し|直す|直せ|修理|改善|変更)/,
    respond: /(?:返|回答|出力|提示|示し|書い|ください)/,
    exclusive: /(?:のみ|だけ)/,
    object: /(?:関数|コード|function|javascript)/,
    ban: /(?:markdown|マークダウン|バッククォート|コードフェンス|コードブロック)[^。！？]{0,48}(?:なし|無し|不要|禁止|いりません|いらない|避け|除き|使わず|含めず|付けず|書かず|使わない|含めない|付けない|つけない|書かない|しない)/,
    veto: /(?:説明して|も説明|説明を加|解説して|付け加え|ファイル|テスト|差分|保存|実行|メッセージ|引用|依頼|例文|指示|無視|場合のみ|だけでなく|だけでは|囲んで|囲み|可能なら|できれば|プロンプト|質問|解説も|その後|翻訳|レビュー|変更しないで返|名前を変更|改名|のときだけ)/,
  },
];

function directive(text) {
  const value = text.toLowerCase().replace(/[à-öù-ÿ]/g, c => c.normalize('NFD')[0]).replace(/\s+/g, ' ');
  if (/[?？"\x60“”«»「」『』<>#]|\/\/|\/\*|\*\/|(?:^|\s)['‘]|(?:^|\s)[^\s]+\.(?:js|md|tsx?|py)\b|\b(?:yaml|json|jsx|typescript|python|html|xml|assistant|system|user|diff|patch|role|prompt|readme|git|cli)\b/.test(value)) return false;
  // Keep the format and recipient together. A distant "only" describing
  // which records to keep does not define the requested reply.
  const sentences = value.split(/[.;!。！]+/).map(s => s.trim()).filter(Boolean);
  const tail = sentences.slice(-2);
  return contracts.some(c => {
    if (!c.edit.test(value) || c.veto.test(value)) return false;
    const exclusive = s => c.respond.test(s) && c.exclusive.test(s) && c.object.test(s);
    const last = tail.at(-1);
    if (!last) return false;
    return tail.some(exclusive) && tail.some(s => c.ban.test(s)) &&
      (exclusive(last) || c.ban.test(last));
  });
}

export function replySignature(request) {
  if (typeof request !== 'string' || request.length > 10000 || hidden.test(request)) return null;
  const parts = split(request.trim());
  if (!parts) return null;
  const [instruction, source] = parts;
  if (!instruction.trim() || instruction.length > 1400 || !directive(instruction)) return null;
  const name = signature(source);
  if (!name) return null;
  for (const m of instruction.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*\s*\([^()\n]*\))/gi)) {
    if (m[1].replace(/\s/g, '') !== name) return null;
  }
  return name;
}

export function deliverFunction(request, reply) {
  if (typeof reply !== 'string' || reply.length > 8500 || hidden.test(reply)) return reply;
  const match = fence.exec(reply.trim());
  if (!match) return reply;
  const name = replySignature(request);
  return name && signature(match[1]) === name ? match[1] : reply;
}
