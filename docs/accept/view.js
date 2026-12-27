'use strict';

(() => {
  const el = id => document.getElementById(id);
  const mode = el('mode');
  const spec = el('spec');
  const reply = el('reply');
  const order = 'name:string,count:integer';
  const ticket = 'start:time,queue:enum/billing/login/other';
  const plain = '{"name":"pears","count":8}';
  const fence = text => '```json\n' + text + '\n```';
  const samples = {
    fenced: [order, fence(plain)],
    plain: [order, plain],
    'wrong-type': [order, '{"name":"pears","count":"8"}'],
    'wrong-count': [order, '{"name":"pears","count":18}'],
    'fenced-ticket': [ticket, fence('{"start":"09:15","queue":"billing"}')],
    'invalid-time': [ticket, fence('{"start":"24:15","queue":"billing"}')],
    'unknown-label': [ticket, '{"start":"09:15","queue":"sales"}'],
    'wrong-queue': [ticket, '{"start":"09:15","queue":"login"}'],
    nested: [null, fence('{"pedido":{"商品":"梨","quantité":8},"destinos":["Lima","東京"]}')],
  };
  const declines = {
    'wrong-type': 'The quoted “8” is a string. The count field needs an integer. APE leaves the value alone.',
    'invalid-time': 'Removing the fence still leaves “24:15”. The start time must be between 00:00 and 23:59.',
    'unknown-label': 'The queue “sales” is outside the allowed list. This ticket accepts only billing, login or other.',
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
    const object = mode.value === 'object';
    const fields = object ? null : spec.value;
    el('field-list').hidden = object;
    el('object-info').hidden = !object;
    let selected;
    for (const [id, [shape, sample]] of Object.entries(samples)) {
      const matches = fields === shape && text === sample;
      if (matches) selected = id;
      el(id).setAttribute('aria-pressed', String(matches));
    }
    const size = text.length > 65536 ? null : new TextEncoder().encode(text).length;
    el('bytes').textContent = size === null ? 'Over 65,536 bytes' : size.toLocaleString('en-US') + ' / 65,536 bytes';
    let validate;
    try {
      validate = object ? window.apeOneObject : window.apeAccept.checkedShape(fields);
    } catch {
      spec.setAttribute('aria-invalid', 'true');
      return show('declined', 'Check the field list',
        'Use comma-separated pairs like start:time,queue:enum/billing/login without spaces. Check names and types below.');
    }
    spec.setAttribute('aria-invalid', 'false');
    if (size === null || size > 65536) {
      return show('declined', 'Reply too large', 'Keep the original response for your fallback. The checker has a 65,536-byte limit.');
    }
    if (!text.trim()) return show('waiting', 'Waiting for a reply', 'Paste the final answer or choose an example above.');

    const result = window.apeAccept.acceptJSON(text, validate);
    if (!result.accepted) {
      if (object) return show('declined', 'Use your fallback',
        'Expected one JSON object. Check for duplicate keys, invalid numbers, extra text or a top-level array.');
      const reason = declines[selected] ??
        'Keep the original for your fallback. Check the JSON, keys, types, 24-hour times and exact label spelling.';
      return show('declined', 'Use your fallback', reason);
    }
    if (selected === 'wrong-count') {
      return show('accepted', 'Format passed, count is wrong',
        'The order contains 8 pears. The reply says 18. Both values are integers, so the checker accepts the reply unchanged.', result.text);
    }
    if (selected === 'wrong-queue') {
      return show('accepted', 'Allowed label, wrong queue',
        'The ticket says billing. The reply says login. Both are allowed labels, so the checker accepts the reply unchanged.', result.text);
    }
    if (result.changed) {
      return show('accepted', 'One Markdown fence removed', object ?
        'The object inside passed unchanged. Check the fields and facts separately.' :
        'The original reply failed the JSON check. The object inside passed with every character preserved.', result.text);
    }
    show('accepted', 'Accepted unchanged', object ? 'One JSON object passed. Check the fields and facts separately.' :
      'The original object already has the required fields and types.', result.text);
  }

  if (typeof window.apeOneObject !== 'function' ||
      !['checkedShape', 'acceptJSON'].every(name => typeof window.apeAccept?.[name] === 'function')) return;
  for (const [id, [shape, sample]] of Object.entries(samples)) {
    el(id).addEventListener('click', () => {
      mode.value = shape === null ? 'object' : 'fields';
      if (shape !== null) spec.value = shape;
      reply.value = sample;
      check();
    });
  }
  mode.addEventListener('change', check);
  spec.addEventListener('input', check);
  reply.addEventListener('input', check);
  check();
})();
