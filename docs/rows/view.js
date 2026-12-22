(() => {
  if (typeof rowCodec === 'undefined') return;
  const { compactRows, restoreRows, maxBytes } = rowCodec;
  const get = id => document.getElementById(id);
  const source = get('source');
  const examples = ['pretty', 'dense', 'nested'];
  const records = ['Pune', 'Surat', 'Chennai', 'Jaipur', 'Kochi', 'Mumbai'].map((city, i) => ({
    stationCode: 'S0' + (i + 1), city, bikesAvailable: [3, 11, 0, 8, 5, 2][i], acceptingReturns: i !== 3,
  }));
  const encoder = new TextEncoder();
  const length = text => encoder.encode(text).length;
  const bytes = n => n.toLocaleString('en-US') + ' bytes';
  let output = null, original = '', restore = false, revision = 0;

  function display(result, decision, reason) {
    output = result;
    get('size').textContent = output === null ? '' : bytes(length(output));
    get('result').dataset.state = output === null ? 'declined' : 'accepted';
    get('decision').textContent = decision;
    get('reason').textContent = reason;
    get('output').hidden = output === null;
    get('output').textContent = output ?? '';
    get('copy').disabled = get('download').disabled = output === null;
    get('feedback').textContent = '';
  }

  function show(text, example, fromFile = false) {
    revision++;
    original = text;
    for (const id of examples) get(id).setAttribute('aria-pressed', String(!restore && id === example));
    get('mode').setAttribute('aria-pressed', String(restore));
    get('input-title').textContent = restore ? 'APE table' : 'Original data';
    get('output-title').textContent = restore ? 'Restored data' : 'Compact table';
    get('origin').textContent = fromFile ?
      'Using the exact bytes. Typing here switches to the text box and normalizes line endings.' :
      'Open a file to preserve original line endings. Pasting or typing uses the text in this box.';
    const before = length(text);
    get('bytes').textContent = bytes(before);
    if (!before) return display(null, 'Waiting for data', restore ? 'Open a table or paste the exact compact output.' :
      'Choose a sample, paste an array or open a file.');
    if (before > maxBytes) return display(null, 'Keep the original', 'The input exceeds 256 KiB.');
    if (restore) {
      const value = restoreRows(text);
      return value === null ? display(null, 'Cannot restore', 'Use an exact APE table from a successful conversion.') :
        display(value, 'Table decoded', 'Download to preserve line endings. Verify the contents against your trusted original.');
    }
    const table = compactRows(text);
    if (table === text || restoreRows(table) !== text) {
      let reason = 'Use the original. The data or layout is unsupported, or a table would not be shorter.';
      try {
        const records = JSON.parse(text);
        if (!Array.isArray(records)) reason = 'Only arrays of records are eligible.';
        else if (records.some(r => r && typeof r === 'object' && Object.values(r).some(v => v && typeof v === 'object'))) {
          reason = 'This input contains nested values. APE keeps them in their original form.';
        }
      } catch { reason = 'This input could not be parsed as JSON. Check the quotes and commas.'; }
      return display(null, 'Unchanged', reason);
    }
    const after = length(table);
    const reduced = (100 * (before - after) / before).toFixed(1);
    const minified = length(JSON.stringify(JSON.parse(text)));
    display(table, reduced + '% fewer bytes', 'Exact round trip verified. Minifying alone gives ' +
      bytes(minified) + '. Token and cost savings depend on the agent.');
  }
  function load(text, sample, file) {
    source.value = text;
    show(text, sample, file);
  }
  function sample(id) {
    restore = false;
    const rows = id === 'nested' ? records.map(({ city, ...item }) => ({ ...item, location: { city } })) : records;
    load(JSON.stringify(rows, null, id === 'dense' ? 0 : 2), id);
  }
  for (const id of examples) get(id).onclick = () => sample(id);
  source.oninput = () => show(source.value);
  get('clear').onclick = () => { load(''); source.focus(); };
  get('mode').onclick = () => {
    if (output !== null) {
      restore = !restore;
      load(output, null, true);
    } else {
      restore = !restore;
      show(original, null, original !== source.value);
    }
  };
  get('open').onclick = () => get('file').click();
  get('file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const id = ++revision;
    try {
      if (file.size > maxBytes) throw new Error();
      const content = await file.arrayBuffer();
      if (id === revision) load(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(content), null, true);
    } catch {
      if (id !== revision) return;
      load('');
      display(null, 'Could not open file', 'Choose a readable UTF-8 file up to 256 KiB.');
    }
  };
  get('copy').onclick = async () => {
    if (output === null) return;
    const id = revision;
    try {
      await navigator.clipboard.writeText(output);
      if (id === revision) get('feedback').textContent = 'Copied. Use Download to preserve exact bytes.';
    } catch {
      if (id !== revision) return;
      const range = document.createRange();
      range.selectNodeContents(get('output'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      get('feedback').textContent = 'Output selected. Use your copy shortcut.';
    }
  };
  get('download').onclick = () => {
    if (output === null) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([output], { type: 'application/json' }));
    link.download = restore ? 'restored.json' : 'ape-table.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  sample('pretty');
})();
