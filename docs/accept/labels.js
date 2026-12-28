'use strict';

(() => {
  if (typeof window.apeLiteralCheck !== 'function') return;
  const el = id => document.getElementById(id);
  const mode = el('mode');
  const fields = { '--label': el('labels'), '--id': el('pattern') };
  const reply = el('reply');
  const source = el('source');
  const labels = 'code/infra/review';
  const pattern = 'DX-/4/NONE';
  const samples = {
    wrapped: ['--label', labels, '`infra`', 'infra'],
    'wrong-label': ['--label', labels, 'code', 'infra'],
    hindi: ['--label', 'हाँ/नहीं', '**हाँ**', 'हाँ'],
    'fenced-id': ['--id', pattern, '```text\nDX-0042\n```', 'DX-0042'],
    'wrong-id': ['--id', pattern, 'DX-0024', 'DX-0042'],
    'short-id': ['--id', pattern, 'DX-42', 'DX-0042'],
  };

  function update(id, text) {
    if (el(id).textContent !== text) el(id).textContent = text;
  }

  function show(state, decision, reason, output = '') {
    el('result').dataset.state = state;
    update('decision', decision);
    update('reason', reason);
    update('output', output);
    el('output').hidden = !output;
    el('empty').hidden = !!output;

    // The source is for a separate comparison after the host's format decision.
    const compare = output && source.value;
    const same = output === source.value;
    el('comparison').dataset.match = compare ? String(same) : '';
    update('comparison', compare ? (same ? 'Matches source' : 'Differs from source') : '');
  }

  function check() {
    const id = mode.value === '--id';
    el('label-rule').hidden = el('label-hint').hidden = id;
    el('id-rule').hidden = el('id-hint').hidden = !id;
    const field = fields[mode.value];
    const spec = field.value;
    const text = reply.value;
    for (const [name, [kind, rule, sample, expected]] of Object.entries(samples)) {
      const active = kind === mode.value && rule === spec && sample === text && expected === source.value;
      el(name).setAttribute('aria-pressed', String(active));
    }
    const size = text.length > 65536 ? null : new TextEncoder().encode(text).length;
    update('bytes', size === null ? 'Over 65,536 bytes' : size.toLocaleString('en-US') + ' / 65,536 bytes');

    const validate = window.apeLiteralCheck(mode.value, spec);
    field.setAttribute('aria-invalid', String(!validate));
    el('cli').hidden = !validate;
    el('invalid-rule').hidden = !!validate;
    update('command', validate ? 'npx --ignore-scripts DattaDhebe/ape accept ' + mode.value + ' "' + spec + '"' : '');
    if (!validate) {
      return show('declined', id ? 'Check the ID pattern' : 'Check the labels', id
        ? 'Use a prefix ending in a dash, a digit count from 1 to 16 and a missing value, as in DX-/4/NONE.'
        : 'Separate 2–32 unique labels with slashes. Start each with a letter and omit spaces.');
    }
    if (!text) return show('waiting', 'Waiting for a reply', 'Paste the complete answer or choose an example.');
    if (size === null || size > 65536) {
      return show('declined', 'Reply too large', 'The limit is 65,536 UTF-8 bytes. Keep the original for your fallback.');
    }
    const result = validate(text);
    if (!result.accepted) {
      return show('declined', 'Use your fallback', id
        ? 'Check the prefix and exact number of digits, including leading zeros. A missing ID needs the specified value.'
        : 'The reply must contain one listed label with matching case and no extra text.');
    }
    const reasons = {
      plain: text === result.text ? 'The value passed unchanged.' : 'Removed surrounding whitespace.',
      ticks: 'Removed one pair of backticks.',
      bold: 'Removed one bold wrapper.',
      fence: 'Removed one code fence.',
    };
    show('accepted', 'Format accepted', reasons[result.format], result.text);
  }

  for (const [name, [kind, rule, sample, expected]] of Object.entries(samples)) {
    el(name).addEventListener('click', () => {
      mode.value = kind;
      fields[kind].value = rule;
      reply.value = sample;
      source.value = expected;
      check();
    });
  }
  mode.addEventListener('change', () => {
    source.value = '';
    check();
  });
  for (const field of [...Object.values(fields), reply, source]) field.addEventListener('input', check);
  check();
})();
