(() => {
  if (typeof RepeatMath === 'undefined' || typeof apeRepeat === 'undefined') return;
  const get = id => document.getElementById(id);
  const text = (id, value) => { get(id).textContent = value; };
  const names = { original: 'Original', installed: 'Installed', stable: 'Stable', reuse: 'Reuse' };
  const changes = {
    'original-reuse': 'Reuse adds APE’s rule, a fixed path for clean client homes and saved replies to the original project.',
    'installed-reuse': 'Both setups use APE’s rule. Reuse adds a fixed path for clean client homes and saved replies.',
    'installed-stable': 'Only the client home path changes. Stable starts each request with a clean home at the same path. Neither setup saves replies.',
    'stable-reuse': 'Both setups start with a clean home at the same path. Only Reuse can replay saved answers.',
  };
  const usd = n => Number.isFinite(n) ? '$' + n.toFixed(6) : 'Unknown';
  const count = (n, noun, plural = noun + 's') => n + ' ' + (n === 1 ? noun : plural);

  function difference(savings) {
    if (!Number.isFinite(savings)) return 'Undefined';
    if (savings === 0) return 'No change';
    const amount = Math.abs(savings) * 100;
    return (amount < 0.05 ? '<0.1' : amount.toFixed(1)) + '% ' + (savings > 0 ? 'lower' : 'higher');
  }

  function showSetup(side, name, row) {
    for (const label of document.querySelectorAll('[data-setup="' + side + '"]')) label.textContent = name;
    for (const field of ['passed', 'calls']) {
      const id = side + '-' + field;
      const bar = get(id + '-bar');
      text(id, row[field] + ' / ' + row.attempts);
      bar.max = row.attempts;
      bar.value = row[field];
    }
  }

  function usage(base, arm, price) {
    const rows = [
      ['Calls with unknown usage', 'unmetered'], ['Fresh input', 'input'], ['Cache reads', 'cacheRead'],
      ['Cache writes', 'cacheWrite'], ['Output', 'output'], ['Total estimate', 'cost'], ['Per correct answer', 'perSuccess'],
    ];
    const table = get('usage');
    table.replaceChildren();
    for (const [label, key] of rows) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      tr.append(th);
      for (const row of [base, arm]) {
        const td = document.createElement('td');
        td.textContent = key === 'cost' || key === 'perSuccess' ? usd(row[key]) : row[key].toLocaleString('en-US');
        tr.append(td);
      }
      table.append(tr);
    }
    text('rates', price === 'full' ?
      'Rates per million tokens are $1 for all input, including cache reads and writes, and $4 for output.' :
      'Rates per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output.');
  }

  function render() {
    const comparison = get('comparison').value;
    const [before, after] = comparison.split('-');
    const price = get('price').value;
    const part = get('part').value;
    const { base, arm, gained, lost, savings } = RepeatMath.compare(apeRepeat, {
      agent: get('agent').value, workload: get('workload').value, repeat: Number(get('repeat').value),
      price, part, base: before, arm: after,
    });
    text('contrast', changes[comparison]);
    text('metric', part === 'duplicates' ? 'Estimated cost per correct duplicate' : 'Estimated cost per correct answer');
    const onlyReplays = part === 'duplicates' && arm.calls === 0 && arm.passed && savings === 1;
    text('change', onlyReplays ? 'No new calls' : difference(savings));
    text('cost', names[before] + ' ' + usd(base.perSuccess) + ' → ' + names[after] + ' ' + usd(arm.perSuccess));
    text('pairs', count(gained, 'pass', 'passes') + ' gained · ' + lost + ' lost');
    text('replays', arm.replayed ? count(arm.replayed, 'replay') + ' · ' +
      count(arm.wrongReplays, 'repeated mistake') : 'No replies were replayed in this selection.');
    const warnings = [];
    if (part === 'duplicates') warnings.push('This excludes the cost of the original answers. Select All requests for the full cost.');
    if (base.unmetered || arm.unmetered) warnings.push('Missing usage prevents a complete cost estimate.');
    if (!base.passed || !arm.passed) warnings.push('A setup with zero passes has no cost per correct answer.');
    if (base.perSuccess === 0) warnings.push('The starting cost is zero, so percentage savings are undefined.');
    if (arm.passed < base.passed) warnings.push('First-attempt accuracy fell.');
    else if (lost) warnings.push('Some previously correct answers failed.');
    text('warning', warnings.join(' '));
    get('warning').hidden = !warnings.length;
    showSetup('base', names[before], base);
    showSetup('arm', names[after], arm);
    usage(base, arm, price);
  }

  render();
  for (const select of document.querySelectorAll('.filters select')) select.addEventListener('change', render);
  get('fallback').hidden = true;
  get('study').hidden = false;
})();
