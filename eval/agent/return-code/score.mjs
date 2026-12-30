import assert from 'node:assert/strict';
import { checkUsage, units } from '../recurring/protocol.mjs';

export function validate(study, rows) {
  assert.equal(rows.length, study.plan.attempts);
  let i = 0;
  for (const b of study.blocks) for (const t of b.order) {
    const row = rows[i++];
    assert.deepEqual(Object.keys(row).sort(), ['agent', 'arm', 'round', 'id', 'status', 'matched',
      'candidate', 'kind', 'code', 'passed', 'delivered', 'changed', ...units].sort());
    for (const key of ['agent', 'arm', 'round']) assert.equal(row[key], b[key]);
    assert.equal(row.id, t.id);
    for (const key of ['matched', 'candidate', 'code', 'passed', 'delivered', 'changed']) {
      assert.equal(typeof row[key], 'boolean');
    }
    if (row.status === 'unknown') {
      for (const k of units) assert.equal(row[k], null);
      assert.equal(row.matched, false);
    } else {
      assert.ok(row.status === 'client' || row.agent === 'codex' && ['verified', 'metered-exit'].includes(row.status));
      checkUsage(row);
    }
    if (['unknown', 'metered-exit'].includes(row.status)) assert.equal(row.kind, 'empty');
    assert.ok(['plain', 'fenced', 'empty', 'other'].includes(row.kind));
    if (row.code) assert.ok(['plain', 'fenced'].includes(row.kind));
    assert.equal(row.passed, row.kind === 'plain' && row.code);
    if (row.changed) assert.ok(row.candidate && row.kind === 'fenced');
    assert.equal(row.delivered, row.changed ? row.code : row.passed);
  }
  for (const batch of Map.groupBy(rows, r => r.id).values()) assert.equal(new Set(batch.map(r => r.candidate)).size, 1);
  for (const batch of Map.groupBy(rows, r => [r.id, r.agent, r.round].join('/')).values()) {
    assert.equal(new Set(batch.map(r => r.matched)).size, 1);
  }
}

const key = r => r.id + '/' + r.round;
const saved = (base, next) => base > 0 && next !== null ? 100 * (1 - next / base) : null;

function total(rows, result) {
  const pass = rows.filter(r => r[result]);
  const ok = rows.every(r => r.status !== 'unknown');
  const sum = field => ok ? rows.reduce((n, r) => n + r[field], 0) : null;
  const input = sum('input'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite'), output = sum('output');
  const price = read => {
    const cost = ok ? (input + cacheRead * read + cacheWrite * 1.25 + output * 4) / 1e6 + sum('extraCost') : null;
    return { cost, perSuccess: ok && pass.length ? cost / pass.length : null };
  };
  return { attempts: rows.length, successes: pass.length, accuracy: 100 * pass.length / rows.length,
    input, cacheRead, cacheWrite, output, tokens: ok ? input + cacheRead + cacheWrite + output : null,
    discounted: price(0.1), full: price(1) };
}

function sample(rows) {
  const pick = arm => rows.filter(r => r.arm === arm);
  const original = pick('original'), replicate = pick('replicate'), installed = pick('installed');
  const candidate = total(installed, 'delivered');
  function contrast(before, after, field) {
    const baseline = total(before, 'passed');
    const optimized = total(after, field);
    const wins = new Set(before.filter(r => r.passed).map(key));
    const gained = after.filter(r => r[field] && !wins.has(key(r))).length;
    const lost = after.filter(r => !r[field] && wins.has(key(r))).length;
    return { gained, lost, tokenPct: saved(baseline.tokens, optimized.tokens),
      discountedPct: saved(baseline.discounted.perSuccess, optimized.discounted.perSuccess),
      fullPct: saved(baseline.full.perSuccess, optimized.full.perSuccess) };
  }
  return { original: total(original, 'passed'), replicate: total(replicate, 'passed'),
    raw: total(installed, 'passed'), candidate, vsOriginal: contrast(original, installed, 'delivered'),
    vsReplicate: contrast(replicate, installed, 'delivered'), variation: contrast(original, replicate, 'passed'),
    vsRaw: contrast(installed, installed, 'delivered'),
    changed: installed.filter(r => r.changed).length, wrong: installed.filter(r => r.changed && !r.delivered).length };
}

export function summarize(rows, screen) {
  const all = sample(rows);
  const rounds = [1, 2, 3].map(round => sample(rows.filter(r => r.round === round)));
  const byLanguage = Object.fromEntries(['en', 'es', 'fr', 'ja'].map(language =>
    [language, sample(rows.filter(r => r.id.startsWith(language + '-')))]));
  const matched = rows.every(r => r.matched && r.status !== 'unknown');
  const checks = [all, ...rounds];
  const gains = rows.filter(r => r.arm === 'installed' && r.changed && r.delivered);
  const supported = screen.eligible && matched && all.wrong === 0 && all.vsRaw.lost === 0 &&
    new Set(gains.map(r => r.id)).size >= 2 && new Set(gains.map(r => r.round)).size >= 2 &&
    checks.every(s => s.candidate.successes >= Math.max(s.original.successes, s.replicate.successes));
  const savings = checks.flatMap(s => [s.vsOriginal, s.vsReplicate]).flatMap(d => [d.discountedPct, d.fullPct]);
  const decision = !matched || savings.includes(null) ? 'inconclusive' : !supported ? 'below' :
    Math.min(...savings) >= 50 ? 'stretch' : Math.min(...savings) >= 30 ? 'target' : 'below';
  return { all, rounds, byLanguage, supported, decision };
}
