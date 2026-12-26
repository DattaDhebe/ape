(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const text = (id, value) => { get(id).textContent = value; };
  const words = n => n.toLocaleString('en-US') + (n === 1 ? ' word' : ' words');

  function checker({ detect, cue }) {
    const request = get('request'), draft = get('draft');
    const manual = get('manual'), min = get('lo'), max = get('hi');
    const mistake = 'Draft a 45-60 word announcement for a bake sale and a separate caption for social media.';
    const examples = {
      example: [request.defaultValue, draft.defaultValue],
      fits: [request.defaultValue, 'Welcome to the Riverwalk Chess Club! We’re glad to have you with us. Join us in the hall this Friday at 6 pm for free practice.'],
      mistake: [mistake, 'Join us at the bake sale for homemade cookies and cakes.\n\nFresh from our ovens!'],
      clear: ['', ''],
    };
    function manualRange() {
      const [lo, hi] = [min, max].map(field => {
        const value = field.valueAsNumber;
        const valid = /^\d+$/.test(field.value) && Number.isSafeInteger(value) && value > 0;
        field.setAttribute('aria-invalid', String(!valid));
        return valid ? value : null;
      });
      if (!lo || !hi) return null;
      if (lo > hi) {
        max.setAttribute('aria-invalid', 'true');
        return null;
      }
      return { lo, hi };
    }
    function display(count, bounds) {
      text('count', words(count));
      text('source', manual.checked ? 'Your range' : 'Detected range');
      text('range', bounds ? bounds.lo === bounds.hi ? words(bounds.lo) : bounds.lo + '–' + words(bounds.hi) :
        manual.checked ? 'Check limits' : 'Unknown');
      get('scale').toggleAttribute('hidden', !bounds);
      if (!bounds) return;
      const position = x => (2 + 96 * x / Math.max(count, bounds.hi * 1.15)) + '%';
      const set = (id, a, b) => {
        get(id).setAttribute('x1', position(a));
        get(id).setAttribute('x2', position(b));
      };
      set('band', bounds.lo, bounds.hi);
      set('marker', count, count);
    }
    function verdict(title, reason, state = '') {
      get('preview').className = ('preview ' + state).trim();
      text('decision', title);
      text('reason', reason);
    }
    function render() {
      const detected = detect(request.value);
      const bounds = manual.checked ? manualRange() : detected;
      const count = draft.value.split(/\s+/u).filter(piece => /[\p{L}\p{N}]/u.test(piece)).length;
      const falseTrigger = request.value.trim() === mistake;
      get('limits').hidden = !manual.checked;
      get('example-note').hidden = !falseTrigger;
      text('example-note', falseTrigger ?
        'Known false trigger. The 45–60 word limit applies only to the announcement. Check the caption separately.' : '');
      const preview = !manual.checked && detected && !falseTrigger ? cue(request.value) : '';
      get('hint').hidden = !preview;
      text('cue', preview);
      display(count, bounds);
      if (!bounds) {
        if (manual.checked) return verdict('Check your limits', 'Use positive whole numbers. The maximum must be at least the minimum.', 'miss');
        return verdict('No single range detected', 'Enter a writing request with a firm word range, or set your own limits below.');
      }
      if (falseTrigger && !manual.checked) {
        return verdict('This range needs review', 'The detector found a number but missed the second task. A combined count would be misleading.', 'miss');
      }
      if (!count) return verdict('Waiting for a draft', 'Enter a draft with at least one word to compare its length.');
      if (count < bounds.lo) return verdict(words(bounds.lo - count) + ' short', 'Develop a required detail using the facts in your request. Check the minimum again after editing.', 'miss');
      if (count > bounds.hi) return verdict(words(count - bounds.hi) + ' over', 'Trim repeated points first. Keep all required facts and check the maximum again.', 'miss');
      verdict('In range', 'The length fits. Check the facts, tone and formatting before accepting the draft.', 'pass');
    }
    for (const [id, pair] of Object.entries(examples)) {
      get(id).addEventListener('click', () => {
        [request.value, draft.value] = pair;
        manual.checked = false;
        min.value = max.value = '';
        get('hint').open = false;
        render();
        if (id === 'clear') request.focus();
      });
    }
    manual.addEventListener('change', () => {
      if (manual.checked) {
        const bounds = detect(request.value);
        min.value = bounds?.lo ?? '';
        max.value = bounds?.hi ?? '';
      }
      render();
    });
    for (const field of [request, draft, min, max]) field.addEventListener('input', render);
    render();
    get('demo-fallback').hidden = true;
    get('demo').hidden = false;
  }

  function comparison(data, { compare }) {
    const names = { baseline: 'Baseline', short: 'Short', fixed: 'Fixed', target: 'Target' };
    const namesFor = {
      'baseline-short': 'Short replaces the client’s default role with concise instructions.',
      'baseline-fixed': 'Fixed combines the short role with a constant reminder on every request.',
      'baseline-target': 'Target combines the short role with a numeric reminder on detected requests.',
      'short-fixed': 'Both use the short role. Fixed adds the same conditional reminder to every request.',
      'short-target': 'Both use the short role. Target adds a numeric reminder only when the detector recognizes a word range.',
    };
    const usd = n => Number.isFinite(n) ? '$' + n.toFixed(6) : 'Undefined';
    const rate = (a, b) => a + ' / ' + b;
    const selected = id => get(id).selectedOptions[0].textContent;
    function change(savings) {
      if (!Number.isFinite(savings)) return 'Undefined';
      if (!savings) return 'No change';
      const pct = Math.abs(savings * 100);
      return (pct < 0.05 ? '<0.1' : pct.toFixed(1)) + '% ' + (savings > 0 ? 'lower' : 'higher');
    }
    function render() {
      const selection = get('comparison').value;
      const [before, after] = selection.split('-');
      const workload = get('workload').value, price = get('price').value;
      const { base, arm, gained, lost, savings } = compare(data, {
        agent: get('agent').value, workload, base: before, arm: after, price, repeat: Number(get('repeat').value),
      });
      const label = ['agent', 'workload', 'repeat'].map(selected).join(' · ');
      for (const [side, name] of [['base', before], ['arm', after]]) {
        for (const node of document.querySelectorAll('[data-side="' + side + '"]')) node.textContent = names[name];
      }
      text('selection', label);
      text('usage-title', label);
      text('contrast', namesFor[selection]);
      const scores = get('scores'), usage = get('usage');
      scores.replaceChildren();
      usage.replaceChildren();
      function metric(name, value, id, table = scores) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = name;
        tr.append(th);
        for (const [side, record] of [['base', base], ['arm', arm]]) {
          const td = document.createElement('td');
          if (id) td.id = side + '-' + id;
          td.textContent = value(record);
          tr.append(td);
        }
        table.append(tr);
      }
      metric('First passes', r => rate(r.passed, r.attempts), 'passed');
      metric('Accuracy', r => (100 * r.passed / r.attempts).toFixed(1) + '%', 'accuracy');
      if (base.bounded) {
        metric('In range', r => rate(r.inRange, r.bounded), 'in-range');
        metric('Too short', r => r.short, 'short');
        metric('Too long', r => r.long, 'long');
        if (base.missing || arm.missing) metric('No word count', r => r.missing, 'missing');
        metric('In range and passed', r => rate(r.withinAndCorrect, r.bounded), 'full-passes');
        metric('Met rubric', r => rate(r.criteriaMet, r.writing), 'rubric');
      }
      metric('Total estimate', r => usd(r.cost), 'spend');
      metric('Per success', r => usd(r.perSuccess), 'cost');
      text('grading', base.bounded ?
        'Length counts cover only requests with word ranges. The rubric row covers all writing in this selection. A writing pass requires all four checks and any stated range.' :
        workload === 'code' ? 'A repair must pass all eight executable cases and preserve its inputs.' :
        workload === 'extraction' ? 'Each bare JSON object must have the exact keys, values and types.' :
        'Each answer must match the requested label exactly, including case.');
      for (const [name, key] of [['Model calls', 'calls'], ['Calls with unknown usage', 'unmetered'], ['Fresh input', 'input'],
        ['Cache reads', 'cacheRead'], ['Cache writes', 'cacheWrite'], ['Output', 'output']]) {
        metric(name, r => r[key].toLocaleString('en-US'), null, usage);
      }
      text('rates', price === 'full' ?
        'Rates per million tokens are $1 for all input, including cache reads and writes, and $4 for output.' :
        'Rates per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output.');
      text('summary', label + '. ' + names[before] + ' passed ' + base.passed + ' of ' + base.attempts + '. ' +
        names[after] + ' passed ' + arm.passed + ' of ' + arm.attempts + '. ' + selected('price') + '.');
      text('change', change(savings));
      text('pairs', gained + (gained === 1 ? ' pass' : ' passes') + ' gained · ' + lost + ' lost');
      const warnings = [];
      if (base.unmetered || arm.unmetered) warnings.push('Missing charges prevent a complete estimate.');
      if (!base.passed || !arm.passed) warnings.push('A setup with zero passes has no cost per success.');
      if (arm.passed < base.passed) warnings.push('First-attempt accuracy fell.');
      else if (lost) warnings.push('Some previously correct answers failed.');
      if (workload === 'selected') warnings.push('This subset covers only two distinct requests.');
      if (after === 'target' && !base.bounded) warnings.push('No request in this workload triggered a numeric reminder.');
      text('warning', warnings.join(' '));
      get('warning').hidden = !warnings.length;
    }
    for (const id of ['agent', 'workload', 'comparison', 'repeat', 'price']) get(id).addEventListener('change', render);
    render();
    get('results-fallback').hidden = true;
    get('study').hidden = false;
  }

  if (window.DraftLength) checker(window.DraftLength);
  if (window.apeTarget && window.TargetMath) comparison(window.apeTarget, window.TargetMath);
})();
