(() => {
  const get = id => document.getElementById(id);
  for (const [code, button, label] of [['command', 'copy', 'status'], ['sample', 'copy-sample', 'sample-status'],
    ['preview', 'copy-preview', 'preview-status'], ['pinned', 'copy-pinned', 'pinned-status']]) {
    const command = get(code);
    const copy = get(button);
    const status = get(label);
    if (!copy || !command || !status) continue;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      status.hidden = false;
      try {
        await navigator.clipboard.writeText(command.textContent);
        status.textContent = 'Command copied.';
      } catch {
        window.getSelection()?.selectAllChildren(command);
        status.textContent = 'Copy the command manually using your browser.';
      }
    });
  }

  if (typeof reporterResults === 'undefined') return;
  const scenario = get('scenario');
  const node = get('node');
  const number = n => n.toLocaleString('en-US');
  function render() {
    const record = reporterResults.find(row => row.node.startsWith('v' + node.value + '.'));
    const samples = record?.samples[scenario.value];
    const ready = samples?.length === 3;
    get('comparison').hidden = !ready;
    get('fallback').hidden = ready;
    if (!ready) return;
    const sum = key => samples.reduce((n, row) => n + row[key], 0);
    const full = sum('full');
    const compact = sum('compact');
    get('reduction').textContent = (100 * (1 - compact / full)).toFixed(1) + '%';
    for (const [key, tokens] of Object.entries({ full, compact })) {
      get(key).textContent = number(tokens);
      const bar = get(key + '-bar');
      bar.max = full;
      bar.value = tokens;
    }
    const body = get('runs').tBodies[0];
    body.replaceChildren();
    for (const [i, pair] of samples.entries()) {
      const row = body.insertRow();
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = i + 1;
      row.append(label);
      row.insertCell().textContent = number(pair.full);
      row.insertCell().textContent = number(pair.compact);
    }
    get('note').textContent = {
      mixed: 'Both reports kept the full failure trace. Removing ordinary pass lines shortened the report.',
      focus: 'All six tests passed. The compact report kept the summary and removed individual pass lines.',
      broader: 'All 55 tests passed. The compact report kept the same test totals as the full report.',
      failure: 'The only test failed. With no passing lines to remove, both reports were identical.',
    }[scenario.value];
  }
  scenario.addEventListener('change', render);
  node.addEventListener('change', render);
  get('filters').hidden = false;
  render();
})();
