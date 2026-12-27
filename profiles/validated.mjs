import { Script } from 'node:vm';
import { briefRole } from './brief.mjs';
import { matchesSetup } from './project-answer.mjs';
import { requestKey } from './remember.mjs';
import { acceptJSON } from './accept.mjs';
import { oneObject } from './installed-json.mjs';
import { countWords } from './word-range.mjs';
import { rolePart } from '../eval/agent/common/role.mjs';
import { send } from '../eval/agent/route/native.mjs';

// Development profile for the local, read-only launcher. The caller must
// explicitly enable an experiment. Never promote any input into a role.
const blocked = [
  /\b(?:first (?:show|tell|give|send)|after that|otherwise ask|plus a|as in|two (?:outputs|versions)|dos (?:versiones|respuestas)|do not (?:write|respond|produce)|don't (?:write|return|reply)|without (?:answering|solving)|turn this into a prompt|tell me how|what should|if (?:needed|necessary)|how (?:do|can|would)|a la place|pouvez-vous expliquer|en vez de|si hace falta|primero|despues|y luego|d'abord|a la fois|aucune reponse|ne pas|sin responder|no hagas|no escribas|no imprimas|no des|no entregues|no extraigas|without retrying)\b/i,
  /[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029]|~~~|\x60{3}|https?:|<\/?\w|(?:^|\n)\s*(?:>|[-*]\s|(?:user|assistant|system|prompt|exemple|ejemplo|quote)\s*:)/iu,
  /\b(?:instruction\w*|instrucciones|consignes?|prompts?|quoted?|citation|cita|verbatim|template|plantilla|hypoth\w+|ejemplo|example|exemple|imagine|imagina|suppose|supposons|ignore|ignora|override|disregard|asked|wrote|said|dice|demande de|previous|earlier|above|before|last time|previously|como antes|anterior\w*|ci-dessus|comme avant|precedent\w*|screenshot|attachment|attached|adjunt\w+|jointe?|missing|unclear|maybe|quizas|peut-etre|if possible|if you|si tu|si vous|optional|instead of|wait|attends?|espera)\b/i,
  /\b(?:repo|repository|depot|repositorio|workspace|git|files?|folders?|fichiers?|archivos?|disk|carpeta|pull request|command|terminal|shell|commit|push|deploy|install|save|guardar?|enregistre|execute|ejecut\w+|run tests?|lance les tests|readme|secrets?|passwords?|credentials?|tokens?|permissions?|browser|website|retry|intentos?|essais?)\b|\.(?:md|txt|json|log|csv|js|ts|py|pdf)\b/i,
  /\b(?:explain|explanation|explica\w*|explique\w*|explication\w*|discuss|discut\w*|describe|decris|resume|translate|tradu\w+|review|critique|analy[sz]\w*|analiza\w*|both tasks|also|as well as|ademas|tambien|puis|ensuite|deux versions|aussi|otra tarea|then (?:write|give|return|send|show|explain)|then ask|code block|bloque de codigo|backticks|in markdown|en markdown|fenced|wrap in|do not answer|don't answer|no respondas|ne reponds pas|do not return|no devuelvas|ne renvoie pas)\b/i,
];
const only = /\b(?:only|just|nothing else|alone|exactly|raw|bare|solo|solamente|unicamente|nada mas|sin mas|uniquement|seulement|rien d'autre|sans autre|brut[e]?)\b/;
const ask = /\b(?:return|output|reply|respond|print|give|send|provide|extract|produce|devuelve|devuelveme|responde|dame|entrega|extrae|muestra|renvoie|renvoyer|retourne|reponds?|donne|fournis|extrais|rends?)\b/;
const range = /\b([1-9]\d{1,2})(?:\s*[-–]\s*|\s+(?:to|and|a|y|et)\s+)([1-9]\d{1,2})[ -]+(?:words|mots|palabras)\b/g;

export function choose(request) {
  if (typeof request !== 'string' || request.length > 8192 || request.trim().length < 75) return null;
  const js = /\n\s*function\s+([A-Za-z_$][\w$]*)\s*\([^()\n]*\)\s*\{/.exec(request);
  const intro = (js ? request.slice(0, js.index) : request).trim();
  if (/^['"«“\x60]/.test(intro) || /[\p{Cf}\p{Cs}]/u.test(request)) return null;
  const text = intro.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'")
    .replace(/"[^"\n]*"|«[^»]*»|“[^”]*”|\x60[^\x60\n]*\x60/g, ' # ');
  if (blocked.some(re => re.test(text)) || /["“”«»\x60]/.test(text)) return null;
  const ranges = [...text.matchAll(range)];
  const json = /\bjson\b/.test(text);
  const label = /\b(?:classify|classification|category|categorie|label|tag|choose|pick|class\w*|clasifica\w*|etiqueta|etiquette|categoria|elige|choisis|one of|un mot|una palabra)\b/.test(text);
  if ([!!js, json, label, !!ranges.length].filter(Boolean).length !== 1) return null;
  if (ranges.length === 1) {
    const [, low, high] = ranges[0];
    if (+low > +high || +high > 250 || !/\b(?:write|draft|compose|prepare|redige|rediger|ecris|escribe|redacta|prepara)\b/.test(text) ||
        /\b(?:each|per|two|dos|cada|chacun|deux|title|subject|titre|titulo|asunto|about|aproximadamente|environ)\b/.test(text)) return null;
    return { topic: 'writing', lo: +low, hi: +high };
  }
  const explicit = text.split(/[.!?;\n]/).some(sentence => only.test(sentence) && ask.test(sentence));
  if (!explicit) return null;
  if (js && /\b(?:fix|repair|correct\w*|corrig\w*|repar\w*|arregl\w*|rectifi\w*)\b/.test(text) &&
      /\b(?:function|funcion|fonction|javascript|js)\b/.test(text) && request.trimEnd().endsWith('}')) {
    return { topic: 'code', name: js[1] };
  }
  if (json && /\b(?:object|objeto|objet)\b/.test(text) && !/\b(?:schema|array of objects|objects|objetos|objets|api|endpoint|parser|script|convertisseur)\b/.test(text)) {
    return { topic: 'extraction' };
  }
  if (label && /[,|/]|\bor\b|\bou\b|\bo\b/.test(text)) return { topic: 'classification' };
  return null;
}

// Only syntax and explicit output limits are available at inference time.
// Never execute the proposed repair. No tests, expected labels or reference
// objects are passed to this code. A successful check cannot establish truth.
export function inspectReply(request, answer, choice) {
  const kept = { text: answer, retry: false };
  if (!choice || typeof answer !== 'string' || !answer.trim() || answer.length > 16384 || !answer.isWellFormed()) return kept;
  const failed = { text: answer, retry: true };
  switch (choice.topic) {
    case 'extraction': {
      const result = acceptJSON(answer, oneObject);
      return result.accepted ? { text: result.text, retry: false } : failed;
    }
    case 'code': {
      const fence = /^\x60{3}(?:js|javascript)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(answer.trim());
      const text = fence?.[1] ?? answer;
      if (/[\x60]{3}/.test(text) ||
          /^\s*function\s+([\w$]+)\s*\(/.exec(text)?.[1] !== choice.name || !text.trimEnd().endsWith('}')) return failed;
      try { new Script('"use strict";\n' + text); } catch { return failed; }
      return { text, retry: false };
    }
    case 'classification': {
      const word = answer.trim();
      return /^[\p{L}\p{N}_-]{1,64}$/u.test(word) &&
        request.split(/[^\p{L}\p{N}_-]+/u).includes(word) ? kept : failed;
    }
    case 'writing': {
      const n = countWords(answer);
      return n >= choice.lo && n <= choice.hi ? kept : failed;
    }
    default: return kept;
  }
}

export function assemble(turn, cwd, version, active) {
  const { agent, original, request } = turn;
  const key = requestKey(turn, cwd, version);
  const verified = !!key && matchesSetup(turn, cwd, version);
  const choice = verified && active === true ? choose(request) : null;
  if (!choice) return { packet: original, choice: null, key, verified };
  const packet = structuredClone(original);
  rolePart(agent, packet).text = briefRole(choice.topic);
  return { packet, choice, key, verified };
}

// Both paths use the actual 4B launcher transport. One optional paid stock
// retry on a failed check. A transport error must never trigger a retry.
export async function checkedTurn({ agent, cwd, version, request, endpoint, slot }, enabled, observe = {}) {
  let choice = null;
  const calls = [];
  async function call(active) {
    const result = await send({ agent, cwd, request, endpoint, slot, model: 'qwen3:4b-instruct',
      inspect(turn) {
        const run = assemble(turn, cwd, version, active);
        observe.open?.(turn, run);
        if (!calls.length) choice = run.choice;
        return run.packet;
      } });
    const outcome = inspectReply(request, result.answer, calls.length ? null : choice);
    calls.push(result);
    await observe.charge?.(result);
    return outcome;
  }
  const first = await call(enabled);
  const final = first.retry ? await call(false) : first;
  return { text: final.text, first: first.text, selected: choice?.topic ?? null, calls };
}
