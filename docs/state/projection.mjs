// Local semantic state for one question about repeated test runs. Only the
// newest status of each suite can affect the answer. Keep the entire prompt
// on ambiguity. Never interpret the paths as instructions or open a file.
function intent(text) {
  if (!text || text.length > 300 || /[^\p{L}\p{M}1 ,.?¿¡、。？:，'’\-]/u.test(text)) return false;
  const q = text.toLowerCase();
  const has = (...tests) => tests.every(t => t.test(q));
  if (has(/\b(?:still|current(?:ly)?|latest|last|final|most recent|now)\b/, /\bfail(?:s|ing|ed|ures?)?\b/,
          /\b(?:paths?|files?|filenames?)\b/, /\b(?:one|1|each|per)\b/, /\blines?\b/)) {
    return !/\b(?:not|never|no|also|before|first run|previous|earlier|ever|how|count|total|changed|flaky|twice|history|between|all runs|except|unless|since|across|why|compare|both|difference|consecutive|were|was|always|sometimes|only if|each run|newly|regression|recovered|including|include|explain)\b/.test(q);
  }
  if (has(/\b(?:siguen?|actual(?:mente)?|ahora|final|últim[ao]s?|reciente|aún|todavía)\b/, /fall[ao]/,
          /\b(?:rutas?|archivos?)\b/, /línea/)) {
    return !/\b(?:no|también|antes|primera|previa|anterior|historial|veces|cuántas|total|cambio|menos|excepto|desde|compara|ambas|diferencia|siempre|incluye|explica|todas las ejecuciones)\b/.test(q);
  }
  if (has(/\b(?:encore|toujours|actuel(?:lement)?|maintenant|finale?|dernier)|dernière|récent/, /échou|échec|en erreur/,
          /chemin|fichier/, /ligne/)) {
    return !/(?:\b(?:pas|aussi|avant|premier|historique|fois|combien|total|sauf|depuis|compare|deux|explique|inclure|toutes les exécutions)\b|précéd|différence|changem)/.test(q);
  }
  return has(/まだ|現在|今も|最新|最後|直近|最終|現時点/, /失敗|落ち|エラー|fail/, /パス|ファイル/, /行/) &&
    !/以前|最初|何回|回数|連続|履歴|比較|変化|除|以外|だけでなく|説明|すべての実行|全実行|毎回|一度でも|前回|過去/.test(q);
}

export function testState(request) {
  if (typeof request !== 'string' || request.length > 24000 || /\r(?!\n)/.test(request)) return null;
  const split = /^([^\r\n]+)(\r?\n)\2/.exec(request);
  if (!split || !intent(split[1])) return null;
  const rows = request.slice(split[0].length).split(split[2]);
  if (rows.length < 140 || rows.length > 265) return null;
  const suites = [];
  let size = 0;
  for (const [i, row] of rows.entries()) {
    const m = /^(?:PASS|FAIL) ((?:[a-zA-Z0-9_-]+\/){2,4}[a-zA-Z0-9_-]+\.(?:test\.js|spec\.ts))$/.exec(row);
    if (!m || m[1].length > 120) return null;
    if (!size && m[1] === suites[0]) size = i;
    if (!size) {
      if (suites.includes(m[1]) || i >= 22) return null;
      suites.push(m[1]);
    } else if (suites[i % size] !== m[1]) return null;
  }
  const runs = rows.length / size;
  if (size < 12 || !Number.isInteger(runs) || runs < 10 || runs > 16) return null;
  const latest = rows.slice(-size);
  const failures = latest.filter(row => row.startsWith('FAIL ')).length;
  if (failures < 1 || failures > 2) return null;
  return { request: split[0] + latest.join(split[2]), runs, size, failures };
}
