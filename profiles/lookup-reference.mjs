import { approvedReference, localReference } from './local-reference.mjs';

// The field and answer-format signals are separate. A file path, a choice of
// labels or a single proper noun does not establish a verbatim lookup.
const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('’', "'").replace(/ +/g, ' ');
const fields = [
  /\b(?:id|identifier|code|number|time|date|day|hour|name|title|address|room|location|venue|building|street|entrance|door|price|fee|amount|cost|phone|colour|color|month|year|deadline|key|value|count|limit|capacity|duration|floor|station|platform|stop|line|route|size)\b/,
  /\b(?:identificador|codigo|numero|hora|fecha|dia|nombre|titulo|direccion|sala|lugar|local|edificio|calle|entrada|puerta|precio|cuota|importe|coste|costo|telefono|mes|ano|plazo|clave|valor|limite|capacidad|duracion|planta|piso|estacion|anden|parada|linea|talla)\b/,
  /\b(?:identifiant|numero|heure|horaire|jour|nom|intitule|titre|adresse|salle|lieu|batiment|rue|entree|porte|prix|tarif|montant|telephone|couleur|mois|annee|delai|cle|valeur|limite|capacite|duree|etage|gare|quai|arret|ligne|taille)\b/,
];
const exact = [
  /\b(?:only|just|verbatim|exact(?:ly)?|alone|nothing else|as (?:shown|printed|written|listed)|no (?:other |extra )?(?:words?|explanation|text)|without (?:explanation|commentary))\b/,
  /\b(?:solo|solamente|unicamente|nada mas|exact[oa]|tal (?:como|cual)|sin (?:explicacion|comentarios?|texto)|literal)\b/,
  /\b(?:uniquement|seul(?:e|ement)?|rien d'autre|exact(?:e|ement)?|tel(?:le)? (?:qu|quel)\w*|sans (?:explication|commentaire|texte))\b/,
];
const broader = [
  // An edit, a derived answer, multiple fields, a label or another subject.
  /\b(?:fix|repair|debug|implement|correct|modify|rename|patch|verify|test|save|run|function|source code|classify|category|label|choose|pick|draft|compose|reword|summari[sz]e|explain|calculate|total|sum|difference|combined|list|join(?:t|ed)?|partner\w*|shared?|transfer\w*|connect\w*|second|next|following|onward|also|which club|only (?:club|group|team|member|branch)|as well|first (?:part|leg)|except|exclude|not|never|without (?:using|consulting)|possibly|whichever|handoff|jointly|co[- ]?hosted|in conjunction|not sure)\b/,
  /\b(?:repar\w*|corrig\w*|arregl\w*|implement\w*|modifi\w*|verific\w*|ejecut\w*|guard\w*|funcion|clasifi\w*|categoria|etiqueta|elig\w*|redact\w*|resume\w*|explica(?:me|r|s)?|calcul\w*|suma|lista|conjunt\w*|compart\w*|colabor\w*|segund\w*|siguiente|tambien|ademas|que club|salvo|excepto|nunca|enlace|conexion|trasbord\w*|transbord\w*)\b/,
  /\b(?:rectifi\w*|execut\w*|enregistr\w*|fonction|class\w*|categorie|etiquette|choisi\w*|redig\w*|expliqu\w*|somme|liste|commun\w*|conjoint\w*|partag\w*|partenair\w*|collabor\w*|deuxieme|suivant\w*|aussi|egalement|quel club|sauf|jamais|correspondance|pas (?:le|la|de|du|celui|celle))\b/,
  /\b(?:or|either|o|ou bien|ou (?:le|la|les|un|une|des)|et puis|l'autre|a la fois|not sure|not certain|no estoy|peut-etre|no (?:el|la|del|de|en|quiero)|si (?:no|ce)|if|unless|depend\w*|selon|segun|via|instead|from memory|confus\w*|mistak\w*|unsure|unspecified|unconfirmed|sin usar|sais pas|pas certain|indirect\w*|clubs|groups|clubes|grupos|groupes|associations|organisations|organizations|codes|names|noms|nombres|dates|fechas)\b/,
  /\b(?:and|y|et)\s+(?:(?:the|el|la|le|l'|su|son|sa|de|du)\s*)?(?:id|code|codigo|name|nombre|nom|address|adresse|direccion|price|precio|prix|time|hora|heure|date|fecha|number|numero)\b/,
];

export function lookupIntent(request) {
  if (typeof request !== 'string' || request.length > 1200 || /[\n\r/\\\x60<>{}]/.test(request) ||
      request.split('?').length > 2) return false;
  const text = normalize(request);
  return fields.some(re => re.test(text)) && exact.some(re => re.test(text)) &&
    !broader.some(re => re.test(text));
}

// An unnamed second entity can still be identified by its site, event or
// address. Keep the full guide if the request repeats a phrase that occurs
// in the approved reference but is absent from the proposed input.
function phrases(text) {
  const words = normalize(text).match(/[\p{L}\d]+/gu) ?? [];
  return new Set(words.slice(1).map((w, i) => words[i] + ' ' + w));
}

export function installLookup({ agent, guide, reference, approval }) {
  let revoked = false;
  const supported = ['codex', 'claude'].includes(agent) && typeof guide === 'string' &&
    typeof reference === 'string' && guide.length <= 32768 && reference.length <= 32768;
  const select = supported && approvedReference(guide, reference, approval);
  const apply = supported && localReference(agent, guide, reference, approval);
  const all = typeof reference === 'string' && reference.length <= 32768 ? phrases(reference) : new Set();

  function preview(request) {
    if (revoked || !supported || !lookupIntent(request)) return guide;
    const proposed = select(request);
    if (proposed === guide) return guide;
    const remaining = phrases(proposed);
    for (const phrase of phrases(request)) {
      if (all.has(phrase) && !remaining.has(phrase)) return guide;
    }
    return proposed;
  }

  // Do not retain request data across turns. The raw packet is never mutated.
  // Any discrepancy in the client's original guide leaves the packet intact.
  function inspect(packet, request, currentGuide) {
    if (revoked || currentGuide !== guide || preview(request) === guide) return packet;
    try { return apply(packet, request); } catch { return packet; }
  }
  return Object.freeze({ preview, inspect, undo() { revoked = true; } });
}
