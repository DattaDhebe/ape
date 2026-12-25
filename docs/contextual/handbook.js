(() => {
  const get = id => document.getElementById(id);
  const labels = {
    extraction: 'Extraction', classification: 'Classification', writing: 'Writing',
    deferred: 'Deferred', ambiguous: 'Ambiguous', 'writing-code': 'Code changes',
    indirect: 'Indirect', restricted: 'Restricted', unrelated: 'Unrelated',
  };
  const outcomes = { match: 'Correct attachment', miss: 'Missed file', control: 'Unchanged control' };
  const outcome = row => row.selected ? 'match' : row.expected ? 'miss' : 'control';
  const { documents, rows } = window.apeHandbook || {};
  // Only display records consistent with this study and its static summary.
  if (!documents || !Array.isArray(rows) || rows.length !== 108 ||
      !Array.from(rows).every((r, i) => r?.id === i + 1 && typeof r.request === 'string' && r.request.trim() &&
        [r.plain, r.supplied, r.added].every(Number.isSafeInteger) && r.plain > 0 &&
        (r.selected === null ? r.added === 0 && r.plain === r.supplied :
          r.selected === r.expected && r.supplied > r.plain && r.added > 0)) ||
      !Object.keys(labels).every(group => {
        const required = ['extraction', 'classification', 'writing'].includes(group);
        const subset = rows.filter(r => r.group === group);
        return subset.length === 12 && subset.filter(r => r.selected).length === (group === 'extraction' ? 3 : 0) &&
          subset.every(r => required ? Object.hasOwn(documents, r.expected) &&
            typeof documents[r.expected] === 'string' && documents[r.expected].trim() && r.request.includes(r.expected) :
            r.expected === null);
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
    get('verdict').textContent = outcomes[outcome(row)];
    get('verdict').className = outcome(row) === 'miss' ? 'loss' : '';
    get('expected').textContent = row.expected || 'None';
    get('selected').textContent = row.selected || 'None';
    get('plain').textContent = String(row.plain);
    get('supplied').textContent = String(row.supplied);
    get('added').textContent = '(+' + (row.supplied - row.plain) + ')';
    get('reference').hidden = !row.expected;
    get('source').textContent = row.expected ? documents[row.expected] : '';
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
  get('reset').addEventListener('click', () => {
    get('group').value = get('outcome').value = 'all';
    filter();
  });
  filter();
  get('study').hidden = false;
  get('fallback').hidden = true;
})();
