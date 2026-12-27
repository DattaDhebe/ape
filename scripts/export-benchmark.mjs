import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published, perSuccess } from '../eval/agent/constrained/report.mjs';
import { agents, languages, tasks } from '../eval/agent/constrained/run.mjs';
import { mix, names } from '../eval/agent/constrained/summary.mjs';

const themes = {
  light: { bg: '#f7fbfe', ink: '#12283c', muted: '#475e75', line: '#d1deea', track: '#e2ebf3',
    before: '#788da7', after: '#007e78', gain: '#00695f', loss: '#a53725' },
  dark: { bg: '#101c2b', ink: '#f2f7fc', muted: '#c0cee0', line: '#304457', track: '#24384b',
    before: '#849bb8', after: '#42d6bd', gain: '#68e1ce', loss: '#ffab9c' },
};
const amount = n => n.toLocaleString('en-US');
const number = n => Number(n.toFixed(2));
const client = r => names[r.agent];
const dollars = arm => perSuccess(arm, 'discounted');
const percent = (a, b, digits) => Math.abs(100 * (1 - b / a)).toFixed(digits) + '%';
const metrics = [
  { label: 'First-pass accuracy', value: a => a.passes / a.attempts, max: 1,
    format: n => (n * 100).toFixed(1) + '%',
    delta: (a, b, r) => Math.abs(r.optimized.passes - r.baseline.passes) + (b > a ? ' more correct' : ' fewer correct') },
  { label: 'Total tokens', value: a => a.tokens, max: 600000, format: amount,
    delta: (a, b) => percent(a, b, 2) + (b < a ? ' fewer' : ' more') },
  { label: 'Est. cost per success', value: dollars, max: 0.002, format: n => '$' + n.toFixed(6),
    delta: (a, b) => percent(a, b, 1) + (b < a ? ' lower' : ' higher') },
];

function canvas(width, height, c, title, description) {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">${title}</title>`,
    `<desc id="desc">${description}</desc>`,
    `<rect width="${width}" height="${height}" rx="18" fill="${c.bg}"/>`,
    '<g font-family="Segoe UI, Arial, sans-serif" style="font-variant-numeric:tabular-nums">',
  ];
  const label = (x, y, text, size = 18, fill = c.ink, weight = 400, anchor = 'start') =>
    svg.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}">${text}</text>`);
  const rect = (x, y, w, h, fill, opacity = 1) =>
    svg.push(`<rect x="${x}" y="${y}" width="${number(w)}" height="${h}" rx="${Math.min(4, h / 2)}" fill="${fill}" opacity="${opacity}"/>`);
  const divider = y => rect(22, y, width - 44, 1, c.line);
  function finish() {
    svg.push('</g>', '</svg>');
    return svg.join('\n') + '\n';
  }
  return { label, rect, divider, finish };
}

// Use a common zero origin and scale for both clients in each metric.
// GitHub renders the static files directly, with a separate compact layout.
export function chart(rows, theme, compact) {
  const c = themes[theme];
  const width = compact ? 468 : 1080;
  const height = compact ? 718 : 416;
  const description = 'Before uses plain text. After uses the application’s fixed answer format. ' +
      rows.map(r => client(r) + ' ' + metrics.map(m => m.label + ' ' +
        [r.baseline, r.optimized].map(arm => m.format(m.value(arm))).join(' to ')).join(', ') + '.').join(' ');
  const { label, rect, divider, finish } = canvas(width, height, c,
    'Before and after output constraints in 480 local agent sessions', description);
  label(24, 37, '480 sessions  ·  6 languages  ·  Qwen3 4B', compact ? 19 : 22, c.ink, 700);
  const legendY = compact ? 68 : 37;
  for (const [index, text, color] of [[0, 'Before', c.before], [1, 'After', c.after]]) {
    const x = (compact ? 24 : 848) + index * 112;
    rect(x, legendY - 13, 21, 12, color);
    label(x + 29, legendY, text, 18, c.muted, 600);
  }
  divider(compact ? 85 : 58);
  const columns = [208, 498, 790];
  if (!compact) metrics.forEach((m, i) => label(columns[i], 96, m.label, 20, c.muted, 600));
  for (const [i, row] of rows.entries()) {
    const y = compact ? 120 + i * 315 : 137 + i * 145;
    label(24, y, client(row), compact ? 22 : 23, c.ink, 700);
    label(compact ? 442 : 24, compact ? y : y + 28, row.baseline.attempts + ' per setup',
      17, c.muted, 400, compact ? 'end' : 'start');
    for (const [j, m] of metrics.entries()) {
      const x = compact ? 24 : columns[j], start = compact ? y + 55 + j * 87 : y;
      const span = compact ? 302 : (j === 2 ? 149 : 166);
      const v = [m.value(row.baseline), m.value(row.optimized)];
      const gain = j === 0 ? v[1] > v[0] : v[1] < v[0];
      const result = v[0] === v[1] ? 'No change' : m.delta(...v, row);
      const color = v[0] === v[1] ? c.muted : gain ? c.gain : c.loss;
      if (compact) label(x, start - 25, m.label, 17, c.muted, 600);
      label(compact ? 442 : x, compact ? start - 25 : start + 66,
        result, compact ? 17 : 19, color, 600, compact ? 'end' : 'start');
      for (const [k, n] of v.entries()) {
        if (!Number.isFinite(n) || n < 0 || n > m.max) throw Error('Review chart scale.');
        const line = start + k * (compact ? 23 : 30);
        rect(x, line - 13, span, 13, c.track);
        rect(x, line - 13, span * n / m.max, 13, k ? c.after : c.before);
        label(compact ? 442 : x + 261, line, m.format(n), compact ? 18 : 20,
          k ? c.ink : c.muted, k ? 700 : 400, 'end');
      }
    }
    if (!i) divider(compact ? 399 : 232);
  }
  return finish();
}

// Print the actual counts as well as the direction of each change.
// Repeats are pooled once. Each cell covers five distinct cases run twice.
function languageChart(rows, theme, compact) {
  const c = themes[theme];
  const groups = rows.filter(row => !row.repeat);
  const title = 'First-pass results by language, before and after';
  const description = 'Correct out of 10. ' + groups.map(r =>
    [client(r), names[r.task], names[r.language], r.baseline.passes, 'to', r.optimized.passes].join(' ')).join('. ') + '.';
  const { label, divider, rect, finish } = canvas(compact ? 468 : 1080, compact ? 822 : 452, c, title, description);
  label(22, 37, 'Correct out of 10  ·  Before → after', compact ? 21 : 24, c.ink, 700);
  if (!compact) label(1056, 37, 'Five cases per cell, each tested twice', 19, c.muted, 400, 'end');
  divider(56);
  for (const [i, agent] of agents.entries()) {
    const top = compact ? 91 + i * 378 : 91;
    const left = compact ? 204 : 258 + i * 410;
    const step = compact ? 122 : 194;
    label(left + step - 3, top, names[agent], 22, c.ink, 700, 'middle');
    if (compact || !i) label(22, top + 32, 'Language', compact ? 17 : 19, c.muted, 600);
    for (const [j, task] of tasks.entries()) {
      const x = left + j * step;
      const mid = x + step / 2 - 3;
      label(mid, top + 32, names[task], compact ? 17 : 19, c.muted, 600, 'middle');
      for (const [index, language] of languages.entries()) {
        const y = top + 74 + index * 48;
        if ((compact || !i) && !j) label(22, y, names[language], compact ? 17 : 20, c.ink, 500);
        const row = groups.find(r => r.language === language && r.agent === agent && r.task === task);
        const { baseline: a, optimized: b } = row;
        if (a.attempts !== 10 || b.attempts !== 10) throw Error('Review the language chart denominator.');
        const delta = b.passes - a.passes;
        const color = delta > 0 ? c.gain : c.loss;
        rect(x, y - 27, step - 6, 41, delta ? color : c.track, delta ? 0.09 + 0.016 * Math.abs(delta) : 0.68);
        label(mid, y, a.passes + ' → ' + b.passes, compact ? 19 : 21, delta ? color : c.muted, delta ? 700 : 400, 'middle');
      }
    }
  }
  if (compact) divider(439);
  return finish();
}

export async function benchmarkFiles() {
  const data = await published();
  const rows = mix(data).filter(row => row.task === 'all');
  const files = new Map();
  for (const theme of ['light', 'dark']) for (const compact of [false, true]) {
    const suffix = (compact ? 'mobile-' : '') + theme + '.svg';
    files.set('benchmark-' + suffix, chart(rows, theme, compact));
    files.set('accuracy-' + suffix, languageChart(data, theme, compact));
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, svg] of await benchmarkFiles()) {
    await writeFile(new URL('../assets/' + name, import.meta.url), svg);
  }
}
