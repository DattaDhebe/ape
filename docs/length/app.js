(() => {
  const get = id => document.getElementById(id);
  const words = n => n + (n === 1 ? ' word' : ' words');

  function demo({ countWords, selectRange, lengthGuard }) {
    const request = get('request');
    const draft = get('draft');
    const short = draft.defaultValue;
    const fits = short + ' Please plan your visit around the closure. Thanks for your patience while we take care of the room.';
    const examples = {
      short: [request.defaultValue, short],
      fits: [request.defaultValue, fits],
      long: [request.defaultValue, fits + ' We look forward to welcoming you back when the work is complete.'],
      skip: ['Write two versions of a library notice in 35–45 words each. The reading room closes at 4 pm on Friday for repairs and reopens at 9 am on Monday.', short],
    };

    function show(title, message, state = '') {
      get('revision').hidden = state !== 'retry';
      get('copied').textContent = '';
      get('decision').textContent = title;
      get('reason').textContent = message;
      document.querySelector('.preview').className = ('preview ' + state).trim();
    }

    function render() {
      const n = countWords(draft.value);
      const bounds = selectRange(request.value);
      get('count').textContent = words(n);
      get('range').textContent = bounds ? bounds.join('–') + ' words' : 'Unrecognized';
      get('scale').toggleAttribute('hidden', !bounds);
      if (!bounds) {
        return show('Request skipped', 'The check couldn’t identify one firm range for the whole reply. Try a single writing request such as “Write a notice in 35–45 words for the library door.”');
      }
      const [lo, hi] = bounds;
      const position = value => (1 + 98 * value / Math.max(n, hi * 1.2)) + '%';
      get('band').setAttribute('x1', position(lo));
      get('band').setAttribute('x2', position(hi));
      get('marker').setAttribute('x1', position(n));
      get('marker').setAttribute('x2', position(n));
      if (!n) return show('Waiting for a draft', 'Enter a draft with at least one word to preview the decision.');
      // Each edit previews a new first draft, never a continuation of a retry.
      const check = lengthGuard(request.value, { textOnly: true, allowRetry: true });
      const feedback = check(draft.value);
      if (feedback) {
        const difference = n < lo ? words(lo - n) + ' short' : words(n - hi) + ' over';
        return show('Retry preview · ' + difference, feedback.reason, 'retry');
      }
      if (n >= lo && n <= hi) {
        return show('In range · No retry', 'The count meets the requested length. Check the facts, tone and other requirements separately.', 'pass');
      }
      show('Draft skipped', 'The draft is outside the range, but the check declined to retry. It skips some questions, refusals, code and unusually long answers.');
    }

    get('copy').addEventListener('click', async () => {
      const check = lengthGuard(request.value, { textOnly: true, allowRetry: true });
      const message = check(draft.value)?.reason;
      if (!message || message !== get('reason').textContent) return render();
      try {
        await navigator.clipboard.writeText(message);
        if (message === get('reason').textContent) get('copied').textContent = 'Revision request copied.';
      } catch {
        if (message !== get('reason').textContent) return;
        window.getSelection()?.selectAllChildren(get('reason'));
        get('copied').textContent = 'Copy the selected revision request manually.';
      }
    });
    for (const [id, [prompt, answer]] of Object.entries(examples)) {
      get(id).addEventListener('click', () => {
        request.value = prompt;
        draft.value = answer;
        render();
      });
    }
    for (const field of [request, draft]) field.addEventListener('input', render);
    render();
    get('demo-fallback').hidden = true;
    get('demo').hidden = false;
  }

  function study({ groups, audit }) {
    const usd = value => Number.isFinite(value) ? '$' + value.toFixed(4) : 'Unavailable';
    const accuracy = (n, total) => n + '/' + total + ' (' + Math.round(100 * n / total) + '%)';
    const filters = ['agent', 'workload', 'repeat', 'pricing'].map(get);
    const label = field => field.selectedOptions[0].textContent;
    const [agent, workload, repeat, pricing] = filters;

    function render() {
      const row = groups.find(g => g.agent === agent.value && g.workload === workload.value && String(g.repeat) === repeat.value);
      const { baseline, optimized } = row;
      const full = pricing.value === 'full';
      const writing = row.workload === 'writing';
      const scores = get('scores');
      const usage = get('usage');
      const metric = (name, value, target = scores) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = name;
        tr.append(th);
        for (const arm of [baseline, optimized]) {
          const td = document.createElement('td');
          td.textContent = value(arm);
          tr.append(td);
        }
        target.append(tr);
      };
      get('selection').textContent = [agent, workload, repeat].map(label).join(' · ');
      scores.replaceChildren();
      usage.replaceChildren();
      get('usage-title').textContent = get('selection').textContent;
      for (const [title, key] of [['Tasks', 'attempts'], ['Measured calls', 'calls'], ['Unmetered calls', 'missing'],
        ['Fresh input', 'input'], ['Cache reads', 'cacheRead'], ['Cache writes', 'cacheWrite'], ['Output', 'output']]) {
        metric(title, a => a[key].toLocaleString('en-US'), usage);
      }
      metric('First draft passed', a => accuracy(a.first, a.attempts));
      metric('Delivered answer passed', a => accuracy(a.passes, a.attempts));
      metric('Retries', a => a.retries);
      metric('Cost per success', a => usd(full ? a.fullCostPerSuccess : a.costPerSuccess));
      metric('Cost for 200 tasks', a => usd(a.missing ? null : (full ? a.fullKnownCost : a.knownCost) * 200 / a.attempts));
      if (writing) {
        for (const [title, key] of [['In range', 'InRange'], ['Met rubric', 'Rubric']]) {
          metric(title + ' · first', a => accuracy(a['first' + key], a.attempts));
          metric(title + ' · delivered', a => accuracy(a['final' + key], a.attempts));
        }
      }
      get('grading').hidden = !writing;
      get('grading').textContent = 'Writing passes require both the requested length and the writing rubric. The last four rows show each requirement separately.';
      const savings = row.cacheMismatch ? null : full ? row.fullSavings : row.savings;
      get('change').textContent = !Number.isFinite(savings) ? 'Unavailable' :
        savings === 0 ? 'No change' : Math.abs(savings * 100).toFixed(1) + '% ' + (savings > 0 ? 'lower' : 'higher');
      get('outcome').textContent = row.inconclusive ? 'The comparison is inconclusive.' :
        row.meetsTarget ? 'This selection met the 30% savings and accuracy target.' : 'This selection missed the 30% savings and accuracy target.';
      get('summary').textContent = filters.map(label).join(', ') + '. Delivered passes with the check off, ' +
        baseline.passes + ' of ' + baseline.attempts + '. With the check on, ' + optimized.passes + ' of ' + optimized.attempts + '.';
      const recovery = optimized.retries ? 'Of the drafts retried, ' + optimized.recovered +
        ' went from failing to passing.' : 'The agent made no retries.';
      get('pairs').textContent = recovery + ' With the check on, the agent gained ' + row.gained +
        ' delivered ' + (row.gained === 1 ? 'pass' : 'passes') + ' and lost ' + row.lost + '.';
      get('caution').hidden = !row.inconclusive;
      get('caution').textContent = row.inconclusive ? row.reasons.join(' ') || 'At least one included comparison is inconclusive.' : '';
    }

    if (audit) {
      get('coverage').textContent = 'In a separate test, the check recognized ' + audit.selected + ' of ' + audit.eligible +
        ' eligible requests and incorrectly selected ' + audit.falsePositives + ' of ' + audit.controls +
        ' controls. In the agent study it recognized ' + audit.active + ' of ' + audit.writing +
        ' writing tasks. It treated “Write it in 32–44 words, using the same tone as before” as a standalone request, even though it needs earlier context. Automatic retries stay off.';
      get('audit').hidden = false;
    }
    for (const field of filters) field.addEventListener('change', render);
    render();
    get('results-fallback').hidden = true;
    get('study').hidden = false;
  }

  if (window.apeLength) demo(window.apeLength);
  if (window.apeResults?.groups?.length) study(window.apeResults);
})();
