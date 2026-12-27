import { projected } from './projected.mjs';

// Parse a field list separately from the requested output and optional
// preservation clauses. All three parts have to agree. Never send the
// internal canonical question to a model or interpret the data as text.
// Only remove fixed introductory clauses about a form or report. A
// free-form preamble might add a second goal, a condition or a new type.
const neutral = [
  /^(?:(?:i am|i['’]m|we are|we['’]re) (?:making|preparing|filling out|filling in|updating)|for) (?:our|my|the|a) (?:(?:new|weekly|monthly|daily|release|status|order|shipping|sales|inventory|customer|test|project|pickup|delivery|export|import) ){0,2}(?:slip|form|report|dashboard|checklist|list|spreadsheet|record|catalog|label|invoice|summary|receipt|display|table)[.,] /iu,
  /^(?:estoy (?:preparando|rellenando|actualizando)|para) (?:el|la|mi|una?|nuestra|nuestro) (?:ficha|formulario|recibo|panel|lista|informe|hoja de cálculo|factura|etiqueta|tabla|registro|resumen)(?: de (?:pedidos|ventas|entregas|clientes|hoy))?[.,] /iu,
  /^(?:je prépare|pour|sur) (?:le |la |l['’]|mon |ma |une? )(?:fiche|tableau|liste|rapport|étiquette|formulaire|suivi|export|facture|reçu|inventaire)(?: de (?:commandes|ventes|livraisons|clients))?[.,] /iu,
];

const forms = {
  en: {
    lead: /^(?:(?:could|can|would) you |please |i (?:only |just )?(?:need|want)(?: you to)? )?(?:please )?/i,
    source: /^(?:from|in|using|given|take|with) (?:the |this )?(?:following |pasted |provided )?(?:json(?: (?:record|data|object))?|object|record)(?: below)?[,:.]? /i,
    verb: /^(?:return|give me|send me|keep|extract|copy|pull out|pull|pick out|show me|output|print|reply with|respond with|select|leave|take|trim (?:this|it|this object|the object) (?:down )?to|reduce (?:this|it|this object|the object) to) /i,
    json: /^(?:a |one |a single |the )?(?:raw |valid |plain |bare |single )?json(?: object)?(?: only)?$/i,
    object: /^(?:a |one |a single |the )?(?:raw |valid |plain |bare |single )?json(?: object)? (?:with|containing|that contains|including|made up of|keeping) /i,
    name: /^(?:the |these |its )?(?:following )?(?:fields? named|fields?|properties|values of)[:,]? /i,
    tail: / (?:from|of|in) (?:the |this )?(?:pasted |following |provided )?(?:object|json(?: object)?|record|input|data|receipt|entry|response|payload)(?: below)?$/i,
    focus: /^(?:just |only |exactly |solely )/i,
    output: /^(?:as |in |in the form of |in a single |into |back as |the result as |it as |them as )/i,
    addition: /(?:[, ]+|^)(?:and )?(?:(?:return|send|give me|show me|output|reply with|respond with) (?:it |them |the result )?)?(?:only |just )?(?:as |in |into |back as )?(?:a |one |a single |the )?(?:valid |plain |raw |bare )?json(?: object)?(?: only)?$/i,
    standalone: /^(?:no (?:explanation|extra text|commentary|other text|markdown|surrounding text)|without (?:commentary|extra text|markdown)|nothing else|(?:preserve|use|keep|retain|leave) (?:the |their |its )?(?:original |same )?(?:field names|names|keys|types|data types|values)(?: and (?:the |their |value |data )?(?:values|types|keys))?(?: unchanged| as is| as they are| intact)?|(?:all )?i (?:need|want) back is (?:the |a )?(?:raw )?json(?: object)?)$/i,
    spare: /(?:,? (?:and )?(?:as is|unchanged|as they are|with no (?:other|surrounding|extra) text|with original (?:types|names)|no (?:markdown|explanation|extra text|other text)|nothing else|without (?:changing|altering) (?:the |their )?(?:keys|names|values|types)(?: (?:or|and) (?:types|values))?))$/i,
  },
  es: {
    lead: /^(?:¿?(?:puedes|podrías|me puedes) |por favor,? |(?:quiero|necesito) )?(?:que )?/iu,
    source: /^(?:(?:de|en|con) (?:este |el )?|del |a partir de (?:este |el )?)(?:siguiente )?(?:(?:objeto|registro|dato) )?json(?: de abajo| siguiente)?[,:.]? /iu,
    verb: /^(?:devuelve|devuélveme|devolver|devuelvas|dame|darme|pásame|pasarme|me pasas|envíame|muéstrame|muestra|responde con|responde en|entrega|extrae|extraer|saca|sacar|copia|copiar|conserva|conservar|deja|dejar|quédate con|selecciona|mantén|reduce (?:esto|este objeto|este json) a) /iu,
    json: /^(?:un |el |un solo |un único )?(?:objeto )?json(?: válido)?$/iu,
    object: /^(?:un |el |un solo |un único )?(?:objeto )?json(?: válido)? (?:con|que (?:incluya|contenga|conserve|tenga|mantenga)) /iu,
    name: /^(?:los |estos )?(?:siguientes )?(?:campos|valores de)[:,]? /iu,
    tail: / (?:del|de este|en este|de|en el) (?:siguiente )?(?:(?:registro|objeto) )?json(?: de abajo| siguiente)?$/iu,
    focus: /^(?:solo |sólo |únicamente |solamente )/iu,
    output: /^(?:como |en |en formato |el resultado en |la respuesta en )/iu,
    addition: /(?:[, ]+|^)(?:y )?(?:(?:devuelve|devuélveme|dame|devuélvelo|responde|responde con|entrégalo) (?:el resultado )?)?(?:solo |sólo |únicamente )?(?:como |en |en formato )?(?:un |un solo |un único |el )?(?:objeto )?json(?: válido)?$/iu,
    standalone: /^(?:sin (?:comentarios|texto adicional|explicación|markdown|nada más)|nada más|(?:conserva|mantén|respeta|usa) (?:los |las |sus )?(?:mismos |mismas )?(?:nombres|claves|tipos|valores)(?: y (?:los |las )?(?:tipos|valores|nombres))?(?: de datos)?(?: originales| tal cual| sin cambios| intactos)?|no cambies (?:las |los )?(?:claves|nombres|tipos|valores)(?: ni (?:los |las )?(?:tipos|valores))?)$/iu,
    spare: /(?:,? (?:tal cual|sin cambios|sin (?:comentarios|texto adicional|explicación|markdown|nada más)|nada más|sin (?:cambiar|modificar) (?:las |los )?(?:claves|nombres|tipos|valores)(?: ni (?:los |las )?(?:tipos|valores))?(?: de datos)?))$/iu,
  },
  fr: {
    lead: /^(?:peux-tu |pourrais-tu |merci de |je (?:veux|voudrais|souhaite) |s['’]il te plaît,? )?/iu,
    source: /^(?:à partir de|de|dans|depuis|avec|du|sur) (?:cet |ce |le |l['’])?(?:objet )?json(?: ci-dessous| suivant| fourni)?[,:.]? /iu,
    verb: /^(?:renvoie|renvoie-moi|renvoyer|réponds en|réponds|donne le résultat en|retourne|retourne-moi|retourner|donne|donne-moi|donner|fournis|extrais|extraire|garde|garder|ne garde que|conserve|conserver|copie|copier|recopie|sélectionne|affiche|réponds avec|réduis (?:cet objet|ce json) à) /iu,
    json: /^(?:un |l['’]|le |un seul |un unique )?(?:objet )?json(?: valide)?(?: uniquement| seulement)?$/iu,
    object: /^(?:un |l['’]|le |un seul |un unique )?(?:objet )?json(?: valide)? (?:avec|contenant|qui (?:contient|garde|conserve)) /iu,
    name: /^(?:les |ces )?(?:champs(?: suivants)?|valeurs de) *[:,]? /iu,
    tail: / (?:de cet|de ce|du|dans ce|dans cet) (?:objet )?json(?: ci-dessous| suivant)?$/iu,
    focus: /^(?:uniquement |seulement |juste )/iu,
    output: /^(?:en |au format |dans |sous forme de |sous forme d['’]|le résultat en )/iu,
    addition: /(?:[, ]+|^)(?:et )?(?:(?:retourne|réponds|renvoie|donne-moi) (?:le résultat )?)?(?:uniquement |seulement |juste )?(?:au format |sous forme d['’]|sous forme de |en |dans )?(?:un |un seul |un unique |l['’])?(?:objet )?json(?: valide)?(?: uniquement| seulement)?$/iu,
    standalone: /^(?:sans (?:autre texte|commentaire|texte supplémentaire|explication|markdown)|rien d['’]autre|(?:garde|conserve|respecte|préserve|utilise) (?:les |leurs )?(?:noms|clés|types|valeurs)(?: et (?:leurs |les )?(?:types|valeurs|noms))?(?: d['’]origine| initiaux| originaux| inchangés| tels quels| de données)?|ne change pas les (?:noms|types|valeurs))$/iu,
    spare: /(?:,? (?:tels quels|sans (?:autre texte|commentaire|texte supplémentaire|explication|markdown|rien ajouter)|rien d['’]autre|sans (?:modifier|changer) (?:les |leurs )?(?:noms|clés|types|valeurs)(?: (?:ou|ni|et) (?:les |leurs )?(?:types|valeurs))?))$/iu,
  },
};

const normalize = {
  en: keys => 'Return only ' + keys + ' as JSON.',
  es: keys => 'Devuelve solo ' + keys + ' como JSON.',
  fr: keys => 'Renvoie uniquement ' + keys + ' en JSON.',
};

function recognize(text, locale) {
  const p = forms[locale];
  const clauses = text.split(/[.?!]\s+/u);
  if (clauses.length > 4) return null;
  let keys, format = false;
  for (let clause of clauses) {
    clause = clause.trim().replace(p.spare, '').replace(p.spare, '');
    if (p.standalone.test(clause)) {
      if (/\bjson\b/iu.test(clause)) format = true;
      continue;
    }
    const first = clause.replace(p.source, '');
    const direct = first.replace(p.lead, '');
    let task = direct.replace(p.verb, '');
    if (task === direct && direct === first && !p.json.test(task.replace(p.focus, ''))) return null;
    task = task.replace(p.focus, '').replace(p.output, '');
    if (p.json.test(task)) { format = true; continue; }
    if (keys) return null;
    if (!p.json.test(task) && !p.object.test(task)) {
      const stripped = task.replace(p.tail, '');
      if (stripped !== task && (!/ (?:in|en) json$/iu.test(task) || p.json.test(clauses.at(-1)))) task = stripped;
    }
    if (p.object.test(task)) {
      task = task.replace(p.object, '');
      format = true;
    } else {
      if (!p.addition.test(task)) task = task.replace(p.tail, '');
      if (p.addition.test(task)) {
        task = task.replace(p.addition, '');
        format = true;
      }
    }
    keys = task.replace(p.tail, '').replace(p.spare, '').replace(p.focus, '').replace(p.name, '').replace(p.focus, '');
    if (!keys || /[.:;?!{}]/.test(keys) || /\b(?:if|unless|except|without|not|instead|otherwise|else|si|excepto|salvo|sin|pero|sauf|sans|sinon|jamais)\b/iu.test(keys)) return null;
  }
  return format && keys ? normalize[locale](keys) : null;
}

export function inlineFields(request) {
  const quick = projected(request);
  if (quick) return quick;
  if (typeof request !== 'string' || request.length > 24000 ||
      /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(request)) return null;
  const start = request.indexOf('{'), end = request.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  const data = request.slice(start, end + 1);
  let before = request.slice(0, start).trim(), after = request.slice(end + 1).trim();
  const fence = /(?:^|\s)(\x60{3}|~~~)(?:json)?$/i.exec(before);
  if (fence) {
    if (!after.startsWith(fence[1]) || !/^(?:\s|$)/.test(after.slice(3))) return null;
    before = before.slice(0, fence.index).trim();
    after = after.slice(3).trim();
  }
  if (before.length + after.length > 420) return null;
  before = before.replace(/(?:^|(?<=[.?!])\s+|[\r\n])(?:input|source|data|datos|entrada|données|entrée|json)\s*:$/iu, '').trim();
  if (before && after) {
    if (/^(?:from|in|using|given|de|del|en|con|à partir de|dans|avec|depuis)$/iu.test(before)) {
      before = '';
      after = after.replace(/^[,:.]\s*/, '');
    } else if (/^(?:here(?: is|['’]s) (?:the|a|this)|este es el|aquí (?:está|tienes) el|voici (?:le|un)) (?:json|record|object|registro|objeto|objet|fichier)(?: json)?[.:]?$/iu.test(before)) before = '';
    else return null;
  }
  const directions = (before || after).replace(/\s+/gu, ' ').replace(/^[.] /u, '').replace(/[.:!?]$/u, '').trim();
  const q = neutral.reduce((text, re) => text.replace(re, ''), directions);
  if (!q || !/\bjson\b/iu.test(q)) return null;
  const possible = [];
  for (const language of Object.keys(forms)) {
    const copy = recognize(q, language);
    const hit = copy && projected(copy + '\n' + data);
    if (hit?.language === language) possible.push(hit);
  }
  return possible.length === 1 ? possible[0] : null;
}
