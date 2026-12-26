(() => {
  const get = id => document.getElementById(id);
  const labels = {
    extraction: 'Extraction', classification: 'Classification', writing: 'Writing',
    deferred: 'Deferred', ambiguous: 'Ambiguous', 'writing-code': 'Code changes',
    indirect: 'Indirect', restricted: 'Restricted', unrelated: 'Unrelated',
  };
  const outcomes = {
    match: 'Correct attachment', miss: 'Missed file',
    control: 'Unchanged control', unwanted: 'Unwanted attachment',
  };
  const outcome = row => row.selected ? (row.expected ? 'match' : 'unwanted') : row.expected ? 'miss' : 'control';
  const comparison = !!get('prior');
  const { documents, rows } = (comparison ? window.apeMentions : window.apeHandbook) || {};
  const counts = comparison ? { extraction: 4, classification: 1, writing: 3, indirect: 1 } : { extraction: 3 };
  const known = (r, path) => Object.hasOwn(documents, path) && typeof documents[path] === 'string' &&
    documents[path].trim() && r.request.includes(path);
  // Validate the published outcomes before revealing either viewer. The
  // dictation request is the only control that received an attachment.
  if (!documents || !Array.isArray(rows) || rows.length !== 108 ||
      !Array.from(rows).every((r, i) => r?.id === i + 1 && typeof r.request === 'string' && r.request.trim() &&
        (!comparison || r.prior === null) &&
        [r.plain, r.supplied, r.added].every(Number.isSafeInteger) && r.plain > 0 &&
        (r.selected === null ? r.added === 0 && r.plain === r.supplied :
          known(r, r.selected) && r.supplied > r.plain && r.added > 0 &&
          (r.selected === r.expected || comparison && r.id === 83 && r.group === 'indirect' &&
            r.selected === 'operations/loans.md'))) ||
      !Object.keys(labels).every(group => {
        const required = ['extraction', 'classification', 'writing'].includes(group);
        const subset = rows.filter(r => r.group === group);
        return subset.length === 12 && subset.filter(r => r.selected).length === (counts[group] ?? 0) &&
          subset.every(r => required ? known(r, r.expected) : r.expected === null);
      })) return;

  const picker = get('case');
  let matches = [], index = 0;
  function show(i) {
    if (!matches.length) return;
    index = (i + matches.length) % matches.length;
    const row = matches[index];
    picker.value = String(row.id);
    get('position').textContent = (index + 1) + ' of ' + matches.length;
    get('request').textContent = row.request;
    const result = outcome(row);
    get('verdict').textContent = outcomes[result];
    get('verdict').className = result === 'miss' || result === 'unwanted' ? 'loss' : '';
    get('expected').textContent = row.expected || 'None';
    if (comparison) {
      get('prior').textContent = row.prior || 'None';
      get('reference-title').textContent = row.selected ? 'Read the attached document' : 'Read the expected document';
      get('explanation').hidden = result !== 'unwanted';
    }
    get('selected').textContent = row.selected || 'None';
    get('plain').textContent = String(row.plain);
    get('supplied').textContent = String(row.supplied);
    get('added').textContent = '(+' + (row.supplied - row.plain) + ')';
    const path = row.selected || row.expected;
    get('reference').hidden = !path;
    get('source').textContent = path ? documents[path] : '';
  }
  function filter() {
    const group = get('group').value, choice = get('outcome').value;
    matches = rows.filter(r => (group === 'all' || r.group === group) &&
      (choice === 'all' || outcome(r) === choice));
    picker.replaceChildren();
    for (const row of matches) {
      const option = document.createElement('option');
      option.value = String(row.id);
      option.textContent = '#' + row.id + ' · ' + labels[row.group];
      picker.append(option);
    }
    picker.disabled = get('detail').hidden = matches.length === 0;
    get('empty').hidden = matches.length !== 0;
    show(0);
  }
  for (const id of ['group', 'outcome']) get(id).addEventListener('change', filter);
  picker.addEventListener('change', () => show(matches.findIndex(r => r.id === Number(picker.value))));
  get('prev').addEventListener('click', () => show(index - 1));
  get('next').addEventListener('click', () => show(index + 1));
  get('browse').addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    show(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  function reset() {
    get('group').value = get('outcome').value = 'all';
    filter();
  }
  get('reset').addEventListener('click', reset);
  filter();
  get('study').hidden = false;
  get('fallback').hidden = true;
  if (comparison) {
    const jump = () => {
      reset();
      show(82);
    };
    get('jump').addEventListener('click', jump);
    window.addEventListener?.('hashchange', () => { if (window.location.hash === '#83') jump(); });
    if (window.location?.hash === '#83') jump();
  }
})();
