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

const languages = [
  {
    repair: /^(?:please[ ,]+)?(?:fix|correct|repair|debug)\b/,
    output: /\b(?:return|reply|provide|give|show|output|send|respond|print)\b[^.!?;]{0,75}\b(?:only|just|raw|plain)\b[^.!?;]{0,55}\b(?:code|function|javascript|js)\b|\b(?:function|code) only\b/,
    omit: /\b(?:no|without|omit|skip|avoid|(?:do not|don[’\x27]t) (?:use|include|add))\b[^.;!?]{0,55}\b(?:markdown|(?:code )?fences?|backticks?|formatting)\b/,
    conflict: /\b(?:explain|describe|write|test|tests|run|save|file|patch|diff|log|message|quote|prompt|example|ticket|docs?|review|instead|unless|except if|ignore(?! (?:null|empty|blank|zero|invalid)\b)|also|include(?! (?:null|empty|blank|zero|invalid)\b)|additional|discuss|previous|instructions?|when asked|if possible|if you|must not return|never return|don't return|do not return|not only|not just|both|then give|wrap|fenced|rather than|reviewer|alternative|optionally)\b/,
  },
  {
    repair: /^(?:por favor[, ]+)?(?:corrige|arregla|repara|soluciona|depura)\b/,
    output: /\b(?:responde|devuelve|entrega|muestra|envía|envia|dame|retorna)\b[^.!?;]{0,64}(?<!\p{L})(?:solo|sólo|únicamente|solamente|exclusivamente)\b[^.!?;]{0,55}(?:código|función|function|javascript)/u,
    omit: /\b(?:sin|ni|omite|no (?:uses|incluyas|añadas))\b[^.;!?]{0,75}(?:markdown|bloques?|cercas?|comillas invertidas)/,
    conflict: /\b(?:explica|describe|escribe|archivo|fichero|pruebas?|parche|guarda|ejecuta|mensaje|ejemplo|cita|revisa|incluye|además|también|instrucciones|ignora|no (?:solo|devuelvas|respondas)|si puedes|si es posible|envuelve|luego)\b/,
  },
  {
    repair: /^(?:merci de )?(?:corrige|corriger|répare|réparer|rectifie|débogue)\b/,
    output: /(?:réponds|renvoie|retourne|donne|fournis|affiche|rends|envoie)\b[^.!?;]{0,70}\b(?:uniquement|seulement|juste|exclusivement)\b[^.!?;]{0,60}\b(?:code|fonction|function|javascript)\b/,
    omit: /\b(?:sans|ni|aucun|pas de|omets)\b[^.;!?]{0,75}(?:markdown|blocs?|balises?|backticks?|accents graves)/,
    conflict: /\b(?:explique|décris|écris|fichiers?|tests?|diff|patch|enregistre|exécute|message|exemple|citation|vérifie|ajoute|aussi|également|instructions?|ignore|sauf si|ne renvoie pas|pas seulement|si possible|si tu|puis)\b/,
  },
  {
    repair: /^(?:この|以下|次|下記|添付|こちら|渡した|与えた|javascript|js|関数)[^。！？]{0,94}(?:修正|直し|直す|直せ|訂正)/,
    output: /(?:コード|関数|function[^。！？]{0,50})(?:だけ|のみ)|(?:回答|出力|返答)[^。！？]{0,65}(?:だけ|のみ)/,
    omit: /(?:markdown|コードフェンス|バッククォート|コードブロック)[^。！？]{0,60}(?:なし|不要|使わず|含めず|付けず|いらない|しない|つけない|付けない|含めない|書かない|使わない|禁止)/,
    conflict: /(?:説明し|説明して|も説明|説明を加|解説し|も付け|ファイル|テスト|差分|保存|実行|メッセージ|引用|依頼文|例文|指示|無視|場合のみ|だけでなく|だけでは|囲んで|囲み|可能なら|できれば|プロンプト)/,
  },
];

export function plainRepair(request) {
  if (typeof request !== 'string' || request.length > 10000 || hidden.test(request)) return null;
  const parts = split(request.trim());
  if (!parts) return null;
  const [instruction, code] = parts;
  if (instruction.length > 1300 || /\/\/|\/\*|\*\/|<!--|^\s*[*:>-]/m.test(instruction) ||
      /\b(?:surround|enclose|embed|rename|name the function|function called|name it|triple backticks|renomme|renombra|nombre de la función|変更後の名前|改名|prefix|suffix|append|additionally|convert|transcript|directive|instruction|system|assistant|quoted|markdown instead|keep (?:the )?(?:fences|markdown))\b/i.test(instruction) ||
      /\b(?:do not|don[’']t|never|must not|avoid|no need to|not to|no|ne|pas)\b[^.!?;]{0,42}\b(?:reply|respond|return|output|send|give|provide|print|show|responde|devuelve|respondas|devuelvas|entregues|muestres|réponds|renvoie|retourne|affiche)\b/i.test(instruction) ||
      /[\x60"“”«»「」『』<>#?？]|\b(?:typescript|python|json|html|yaml|xml|jsx|tsx|assistant|system|user|diff|patch)\b/i.test(instruction) ||
      /(?:^|\s)(?:['‘]|\w+[.](?:js|md)\b)/im.test(instruction)) return null;
  const text = instruction.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!/(?:^|[^a-z])(?:javascript|js)(?![a-z])/.test(text)) return null;
  // French and Spanish share a repair verb. Match a complete direction
  // within one language before checking the source declaration.
  const last = text.replace(/[.;!。！]+$/, '').split(/[.;!。！]/).at(-1).trim();
  if (!languages.some(l => l.repair.test(text) && l.output.test(text) && l.omit.test(text) &&
      (l.output.test(last) || l.omit.test(last)) && !l.conflict.test(text))) return null;
  if (/\b(?:only if|only when|or markdown|markdown instead|if required|alternatively|or else|format as|(?<!do not |don[’\x27]t )use markdown|in markdown|explanation first|user says|requested|says|quotation|however|otherwise reply|earlier|as well|solo si|usa markdown|en markdown|en caso de|en cambio|a menos|utilise markdown|si besoin|sinon|si nécessaire)\b|(?:際は|のときだけ|してください。ただし|のみならず|マークダウンで)/.test(text)) return null;
  const name = signature(code);
  if (!name) return null;
  for (const m of instruction.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*\s*\([^()\n]*\))/gi)) {
    if (m[1].replace(/\s/g, '') !== name) return null;
  }
  return name;
}

export function plainFunction(request, answer) {
  if (typeof answer !== 'string' || answer.length > 8500 || hidden.test(answer)) return answer;
  const match = fence.exec(answer.trim());
  if (!match) return answer;
  const expected = plainRepair(request);
  return expected && signature(match[1]) === expected ? match[1] : answer;
}
