'use strict';

(() => {
  const el = id => document.getElementById(id);
  const spec = el('spec');
  const reply = el('reply');
  const example = 'name:string,count:integer';
  const plain = '{"name":"pears","count":8}';
  const samples = {
    fenced: '```json\n' + plain + '\n```',
    plain,
    'wrong-type': '{"name":"pears","count":"8"}',
    'wrong-count': '{"name":"pears","count":18}',
  };

  function show(state, title, reason, output = '') {
    el('result').dataset.state = state;
    if (el('decision').textContent !== title) el('decision').textContent = title;
    if (el('reason').textContent !== reason) el('reason').textContent = reason;
    el('output').textContent = output;
    el('output').hidden = !output;
    el('empty').hidden = !!output;
  }

  function check() {
    const text = reply.value;
    const fields = spec.value;
    for (const [id, sample] of Object.entries(samples)) {
      el(id).setAttribute('aria-pressed', String(fields === example && text === sample));
    }
    const size = text.length > 65536 ? null : new TextEncoder().encode(text).length;
    el('bytes').textContent = size === null ? 'Over 65,536 bytes' : size.toLocaleString('en-US') + ' / 65,536 bytes';
    let validate;
    try {
      validate = window.apeAccept.objectShape(fields);
    } catch {
      spec.setAttribute('aria-invalid', 'true');
      return show('declined', 'Check the field list',
        'Use comma-separated pairs like name:string,count:integer without spaces. Check names and types below.');
    }
    spec.setAttribute('aria-invalid', 'false');
    if (size === null || size > 65536) {
      return show('declined', 'Reply too large', 'Keep the original response for your fallback. The checker has a 65,536-byte limit.');
    }
    if (!text.trim()) return show('waiting', 'Waiting for a reply', 'Paste the final answer or choose an example above.');

    const result = window.apeAccept.acceptJSON(text, validate);
    if (!result.accepted) {
      const reason = fields === example && text === samples['wrong-type']
        ? 'The quoted “8” is a string. The count field needs an integer. APE leaves the value alone.'
        : 'Keep the original for your fallback. Check for extra text, malformed JSON, missing or repeated keys and incorrect types.';
      return show('declined', 'Use your fallback', reason);
    }
    if (fields === example && text === samples['wrong-count']) {
      return show('accepted', 'Format passed, count is wrong',
        'The order contains 8 pears. The reply says 18. Both values are integers, so the checker accepts the reply unchanged.', result.text);
    }
    if (result.changed) {
      return show('accepted', 'One Markdown fence removed',
        'The original reply failed the JSON check. The object inside passed with every character preserved.', result.text);
    }
    show('accepted', 'Accepted unchanged', 'The original object already has the required fields and types.', result.text);
  }

  if (!window.apeAccept) return;
  for (const [id, sample] of Object.entries(samples)) {
    el(id).addEventListener('click', () => {
      spec.value = example;
      reply.value = sample;
      check();
    });
  }
  spec.addEventListener('input', check);
  reply.addEventListener('input', check);
  check();
})();
