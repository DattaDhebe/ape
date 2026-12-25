'use strict';

// Display the verified estimates and decisions directly. Never average
// repeat percentages or infer a saving from partially metered attempts.
function showTwoChecks({ results, qualifies }, compareCases = false) {
  const el = id => document.getElementById(id);
  const agents = { codex: 'Codex', claude: 'Claude Code' };
  const notes = {
    code: 'Each fix must pass two public and eight hidden tests. Three of the six repairs require a failed report before editing. All six require a passing report after the final save.',
    extraction: 'Extraction requires exact JSON values and types.',
    classification: 'Classification requires the exact label.',
    writing: 'Writing requires a majority of three blinded AI reviewers to approve each of four criteria, including the word limit.'
  };
  const percent = ratio => (ratio * 100).toFixed(1) + '%';
  const money = cost => cost === null ? 'Undefined' : '$' + cost.toFixed(5);
  const count = n => n.toLocaleString('en-US');
  const total = s => s.input + s.output + s.cacheRead + s.cacheWrite;
  const minimum = (s, text) => (s.unknownCalls ? '≥ ' : '') + text;
  const decision = row => row.inconclusive ? 'Inconclusive' : row.meetsTarget ? 'Target met' : 'Target missed';
  const passes = s => s.first + ' of ' + s.attempts;
  const perPass = s => s.costPerSuccess === null ? null : total(s) / s.success;
  const explanations = {
    'Zero successful tasks in an arm.': 'At least one setup had no successful tasks.',
    'Savings below 30%.': 'Savings fell short of 30%.',
    'Cost comparison undefined in at least one repeat.': 'At least one repeat lacks a cost comparison.',
    'Target decision varies across repeats.': 'A repeat and the combined result disagree on the target.',
    'Missing timely starting or first save receipts in a repeat.': 'A repeat lacked a timely first-read report or a confirmed first-save report.',
    'No receipt for a failed public case in a repeat.': 'In at least one repeat, the agent received no example of a failed public test.',
    'An unverified provider charge leaves only a minimum known spend.': 'Some usage is missing. We can only estimate the minimum spend.'
  };
  function change(savings) {
    if (savings === null) return 'Undefined';
    if (savings === 0) return 'Unchanged';
    const amount = Math.abs(savings) < 0.0005 ? '<0.1%' : percent(Math.abs(savings));
    return amount + (savings > 0 ? ' lower' : ' higher');
  }

  function row(id, heading, values) {
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = heading;
    tr.append(title);
    for (const value of values) {
      const cell = document.createElement('td');
      if (Array.isArray(value)) {
        const note = document.createElement('small');
        note.textContent = value[1];
        cell.textContent = value[0];
        cell.append(note);
      } else cell.textContent = value;
      tr.append(cell);
    }
    el(id).append(tr);
    return tr;
  }

  function update() {
    const agent = el('agent').value;
    const workload = el('workload').value;
    const code = workload === 'code';
    const repeat = Number(el('repeat').value);
    const group = results[el('cache').value][agent][workload];
    const selected = repeat ? group.byRepeat.find(r => r.repeat === repeat) : group;
    const { baseline, optimized, savings, lost, gained, reasons } = selected;
    const sides = [baseline, optimized];
    const partial = sides.some(s => s.unknownCalls);
    el('change').textContent = savings === null ? 'Cost comparison unavailable' :
      'Estimated cost per pass ' + change(savings).toLowerCase();
    el('verdict').textContent = decision(selected);
    const candidate = compareCases ? 'the second setup' : 'the short role';
    el('matched').textContent = 'On matched projects, ' + candidate + ' gained ' + gained +
      (gained === 1 ? ' first pass' : ' first passes') + ' and lost ' + lost + '.';
    el('reasons').textContent = reasons.map(reason => explanations[reason] ?? reason).join(' ');
    el('reasons').hidden = !reasons.length;
    el('mode').textContent = code ? (compareCases ? 'Up to two automatic checks and one example' :
      'Up to two automatic checks, plus manual tests') : 'Tests on request';
    sides.forEach((s, i) => {
      el('first-' + i).textContent = passes(s);
      el('accuracy-' + i).textContent = percent(s.firstAccuracy) + ' first passes';
      el('bar-' + i).max = s.attempts;
      el('bar-' + i).value = s.first;
      el('price-' + i).textContent = money(s.costPerSuccess);
      el('tokens-' + i).textContent = minimum(s, count(total(s)));
      el('runs-' + i).textContent = minimum(s, count(s.manual + s.attached + s.savedChecks));
    });
    const [before, after] = sides.map(perPass);
    el('token-change').hidden = !before || after === null;
    el('token-change').textContent = el('token-change').hidden ? '' :
      'Tokens per pass ' + change(1 - after / before).toLowerCase() + ', including cache reads and writes.';
    const basis = compareCases ? (code ?
      'Both setups keep the agent’s usual instructions. We tested the automatic checks and the example together.' :
      'These read-only projects have the same setup on both sides. Automatic checks and examples are unavailable.') :
      (code ? 'This comparison includes both the shorter role and automatic checks.' :
        'Read-only projects receive the shorter role alone. Automatic checks cannot run.');
    el('basis').textContent = basis + (partial ? ' Missing usage makes totals marked ≥ lower bounds.' : '');
    const rate = group.rates;
    const price = key => '$' + rate[key].toFixed(2);
    el('pricing').textContent = 'Per million tokens, fresh input costs ' + price('input') +
      ', cache reads ' + price('cacheRead') + ', cache writes ' + price('cacheWrite') + ' and output ' + price('output') + '.';
    for (const id of ['rounds', 'activity', 'usage']) el(id).replaceChildren();
    for (const run of [group, ...group.byRepeat]) {
      const score = s => [passes(s), money(s.costPerSuccess)];
      const tr = row('rounds', run === group ? 'Both' : 'Repeat ' + run.repeat,
        [score(run.baseline), score(run.optimized), [change(run.savings), decision(run)]]);
      if (run === selected) tr.setAttribute('aria-current', 'true');
    }
    el('overall').textContent = 'Across all four workloads and both prices, ' + agents[agent] +
      (qualifies[agent] ? ' met the 30% target.' : ' did not establish the 30% target.');
    if (compareCases) {
      const groups = Object.values(results[el('cache').value][agent]);
      const mix = arm => {
        const rows = groups.map(g => (repeat ? g.byRepeat.find(r => r.repeat === repeat) : g)[arm]);
        const sum = k => rows.reduce((n, r) => n + r[k], 0);
        const cost = sum('variableCost') + sum('setup');
        const success = sum('success');
        return { first: sum('first'), attempts: sum('attempts'), cost, unknownCalls: sum('unknownCalls'),
          perPass: success && !sum('unknownCalls') ? cost / success : null };
      };
      const original = mix('baseline'), feedback = mix('optimized');
      const show = s => passes(s) + ' correct at ' + minimum(s, money(s.cost)) + ' total';
      el('mix').textContent = 'Manual checks gave ' + show(original) + '. Case feedback gave ' +
        show(feedback) + '. ' + (original.perPass && feedback.perPass !== null ?
          'Estimated cost per success was ' + change(1 - feedback.perPass / original.perPass) +
            ' (' + money(original.perPass) + ' → ' + money(feedback.perPass) + ').' :
          'Combined cost per success cannot be compared with missing charges or zero successes.');
    }

    el('activity-note').textContent = notes[workload] + (code ? '' :
      ' Two projects include the source in the request. The other two require the agent to find and use it.');
    el('manual-note').hidden = !code;
    function measures(id, entries) {
      for (const [key, name] of entries) row(id, name, sides.map(s => count(s[key])));
    }
    measures('activity', code ? [
      ['executable', 'Saved fixes passing all ten tests'],
      ['manual', 'Manual test runs'],
      ['attached', 'First-read checks run'],
      ['seen', 'First-read results seen in time'],
      ['requestedEarly', 'Required failures seen via first read'],
      ['savedChecks', 'First-save checks run'],
      ['savedSeen', 'First-save results received'],
      ...compareCases ? [
        ['failedSave', 'First-save checks that failed'],
        ['changed', 'Previously passing public tests that failed'],
        ['sameTotal', 'New failures with an unchanged pass count'],
        ['notes', 'Examples attached to failed checks'],
        ['noticed', 'Examples received by the agent'],
        ['extraBytes', 'Bytes added by examples']
      ] : [],
      ['laterSaves', 'Saves after the first'],
      ['after', 'Passing reports received after the last save'],
      ['strict', 'Passes with manual evidence alone']
    ] : [
      ['inlinePassed', 'Passes with source in the request'],
      ['consulted', 'Correct project sources consulted'],
      ['filePassed', 'Passes requiring a project file'],
      ['manual', 'Manual test runs']
    ]);
    measures('usage', [
      ['calls', 'Metered model calls'], ['unknownCalls', 'Calls missing usage'],
      ['input', 'Fresh input tokens'], ['cacheRead', 'Cache reads'], ['cacheWrite', 'Cache writes'],
      ['output', 'Output tokens']
    ]);
    row('usage', 'Tokens per pass', [before, after].map(n => n === null ? 'Undefined' : count(Math.round(n))));
    row('usage', 'Failed attempts', sides.map(s => s.attempts - s.success));
    row('usage', 'Sessions at call limit', sides.map(s => s.statuses.limit));
    row('usage', 'Client exits', sides.map(s => s.statuses.exit));
    row('usage', 'Total estimate', sides.map(s => minimum(s, money(s.variableCost))));
  }

  for (const id of ['agent', 'workload', 'repeat', 'cache']) el(id).addEventListener('change', update);
  update();
  el('fallback').hidden = true;
  el('dashboard').hidden = false;
}

if (globalThis.apeChanges) showTwoChecks(globalThis.apeChanges, true);
else if (globalThis.apeTwoChecks) showTwoChecks(globalThis.apeTwoChecks);
