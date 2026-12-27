'use strict';

const languageNames = {
  en: 'English', ar: 'العربية', 'zh-Hans': '简体中文', fr: 'Français', de: 'Deutsch',
  hi: 'हिन्दी', ja: '日本語', 'pt-BR': 'Português do Brasil', es: 'Español', sw: 'Kiswahili',
};

function preferred(locales) {
  for (const language of locales) {
    let locale;
    try { locale = new Intl.Locale(language); } catch { continue; }
    if (Object.hasOwn(languageNames, locale.baseName)) return locale.baseName;
    if (locale.language === 'zh' && locale.maximize().script === 'Hans') return 'zh-Hans';
    if (Object.hasOwn(languageNames, locale.language)) return locale.language;
  }
  return 'en';
}

function pairedExamples(reference, tag, fields) {
  let language;
  try { [language] = Intl.getCanonicalLocales(tag.trim()); } catch { /* Explain below. */ }
  if (!language || language === 'en' || !/^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(language)) {
    throw Error('Enter a language tag different from the English reference, such as ar or pt-BR.');
  }
  if (fields.length !== reference.cases.length + 2 || fields.some(text => !text.trim())) {
    throw Error('Fill in both instructions and all four messages.');
  }
  const [baseline, candidate, ...inputs] = fields.map(t => t.trim());
  if (baseline === candidate) throw Error('Give the two instructions distinct wording.');
  const labels = reference.task === 'classification' ? ['billing', 'shipping', 'other'] : ['ORD-', 'NONE'];
  for (const label of labels) {
    const exact = new RegExp('(?:^|[^A-Za-z0-9_])' + label + '(?![A-Za-z0-9_])');
    if (![baseline, candidate].every(s => exact.test(s))) {
      throw Error('Keep ' + label + ' in both instructions exactly as written.');
    }
  }
  const codes = text => (text.match(/(?<![A-Za-z0-9_])(?:ORD|TRK)-[0-9]+(?![A-Za-z0-9_])/g) ?? []).sort().join(' ');
  const cases = reference.cases.map(({ id, input, expected }, i) => {
    if (codes(input) !== codes(inputs[i])) throw Error('Preserve every code in ' + id + ', including repetitions.');
    return { id, input: inputs[i], expected };
  });
  const task = reference.task;
  return [
    { language: 'en', task, baseline: reference.baseline, candidate: reference.candidate,
      cases: reference.cases.map(({ id, input, expected }) => ({ id, input, expected })) },
    { language, task, baseline, candidate, cases },
  ];
}

function practicePage(doc, groups) {
  const get = id => doc.getElementById(id);
  const make = (tag, text) => {
    const item = doc.createElement(tag);
    if (text !== undefined) item.textContent = text;
    return item;
  };
  const pick = lang => groups.find(g => g.language === lang && g.task === get('task').value);
  const choice = get('language');
  for (const [lang, name] of Object.entries(languageNames)) {
    const option = make('option', name);
    option.lang = option.value = lang;
    option.dir = 'auto';
    choice.append(option);
  }
  const requested = new URL(doc.URL).searchParams.get('lang');
  choice.value = preferred(requested ? [requested, ...navigator.languages] : navigator.languages);

  // Isolate machine labels from surrounding punctuation in RTL text. Never
  // alter the source sent to the runner or insert invisible direction marks.
  function localText(el, text, language) {
    el.lang = language;
    el.dir = 'auto';
    const chunks = text.split(/((?:ORD|TRK)-[0-9]*|NONE|billing|shipping|other)/g);
    el.replaceChildren(...chunks.map((part, i) => {
      if (i % 2 === 0) return part;
      const code = make('bdi', part);
      code.dir = 'ltr';
      return code;
    }));
  }

  function scores({ model, series }) {
    const r = series[Number(get('round').value)];
    const article = make('article');
    const table = make('table');
    const head = make('thead'), tr = make('tr'), body = make('tbody');
    for (const title of ['Measure', 'Original', 'Short']) {
      const label = make('th', title);
      label.scope = 'col';
      tr.append(label);
    }
    head.append(tr);
    const cost = n => n === null ? '—' : '$' + n.toFixed(6);
    for (const [name, format] of [
      ['First pass', x => x.passes + '/' + x.attempts],
      ['Input', x => x.input], ['Output', x => x.output], ['Total tokens', x => x.tokens],
      ['Truncated', x => x.truncated], ['Est. spend', x => cost(x.spend)],
      ['Per success', x => cost(x.perSuccess)],
    ]) {
      const row = make('tr'), title = make('th', name);
      title.scope = 'row';
      row.append(title, make('td', format(r.baseline)), make('td', format(r.candidate)));
      body.append(row);
    }
    table.append(make('caption', model), head, body);
    article.append(table);
    for (const [label, ids] of [['Lost', r.lost], ['Gained', r.gained]]) {
      const note = make('p', label + ' ' + ids.length + (ids.length ? ' · ' + ids.join(', ') : ''));
      if (ids.length && label === 'Lost') note.className = 'loss';
      article.append(note);
    }
    return article;
  }

  function render() {
    const group = pick(choice.value);
    choice.dir = choice.value === 'ar' ? 'rtl' : 'ltr';
    for (const [id, text] of [['long', group.baseline], ['short', group.candidate]]) {
      localText(get(id), text, group.language);
    }
    get('examples').replaceChildren(...group.cases.map(({ id, input, expected }) => {
      const row = make('div'), message = make('span');
      localText(message, input, group.language);
      row.append(make('strong', id), message, make('code', expected));
      return row;
    }));
    get('summary').textContent = [languageNames[group.language], get('task').selectedOptions[0].textContent,
      get('round').selectedOptions[0].textContent].join(' · ');
    get('models').replaceChildren(...group.scores.map(scores));
  }

  // Keep both tasks' unfinished translations in this document. Never store drafts.
  function editor() {
    const ref = pick('en');
    const pane = make('div');
    pane.id = 'draft-' + ref.task;
    const fields = [['Original', ref.baseline], ['Short', ref.candidate], ...ref.cases.map(c => [c.id, c.input])];
    for (const [name, text] of fields) {
      const label = make('label'), source = make('span'), target = make('textarea');
      source.append(make('strong', name), make('span', text));
      target.rows = text === ref.baseline ? 6 : 4;
      target.dir = 'auto';
      target.autocomplete = 'off';
      target.maxLength = 4000;
      label.append(source, target);
      pane.append(label);
    }
    get('editor').append(pane);
    return pane;
  }

  const panes = new Map();
  const tags = new Map();
  get('tag').addEventListener('input', () => tags.set(get('task').value, get('tag').value));
  function task() {
    const id = get('task').value;
    get('tag').value = tags.get(id) ?? '';
    if (!panes.has(id)) panes.set(id, editor());
    for (const [key, pane] of panes) pane.hidden = key !== id;
    get('message').textContent = '';
    render();
  }
  get('task').addEventListener('change', task);
  choice.addEventListener('change', render);
  get('round').addEventListener('change', render);
  get('export').addEventListener('click', () => {
    const pane = panes.get(get('task').value);
    const values = Array.from(pane.querySelectorAll('textarea'), el => el.value);
    const output = get('message');
    try {
      const pair = pairedExamples(pick('en'), get('tag').value, values);
      const blob = new Blob([JSON.stringify(pair, null, 2) + '\n'], { type: 'application/json' });
      const link = make('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'translation.local.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      output.textContent = 'Prepared two languages and four matched cases. Review the meaning before sharing.';
    } catch (error) { output.textContent = error.message; }
  });
  task();
}

if (typeof module === 'object') module.exports = { pairedExamples, preferred };
else practicePage(document, globalThis.APE_PRACTICE);
