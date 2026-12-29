'use strict';
(() => {
  const get = id => document.getElementById(id);
  const set = (id, text) => { get(id).textContent = text; };
  const node = (name, text, style) => {
    const el = document.createElement(name);
    if (text !== undefined) el.textContent = text;
    if (style) el.className = style;
    return el;
  };
  const amount = n => n === null ? '—' : '$' + n.toFixed(6);
  const number = n => n.toLocaleString('en-US');
  const names = ['Original','Search'];
  const percent = value => (100*value).toFixed(1) + '%';

  function row(head, values) {
    const tr = node('tr');
    const th = node('th', head);
    th.scope = 'row';
    tr.append(th, ...values.map(s => node('td',s)));
    return tr;
  }

  function screens() {
    for (const [title, projects] of [['18 new projects',patchStudy.fresh],['42 earlier projects',patchStudy.history]]) {
      const table = node('table');
      const tr = node('tr');
      for (const text of ['Method · tests','Correct','Wrong','None']) {
        const th = node('th',text);
        th.scope = 'col';
        tr.append(th);
      }
      const head = node('thead');
      head.append(tr);
      const body = node('tbody');
      for (const [field,title] of [['scanner','Scanner · 2'],['focused','Acorn · 2'],['both','Acorn · 5']]) {
        body.append(row(title,[true,false,null].map(score => projects.filter(t => t[field] === score).length)));
      }
      table.append(node('caption',title),head,body);
      get('screens').append(table);
    }
  }

  function priceBars(arms) {
    const bars = get('bars');
    bars.replaceChildren();
    const max = Math.max(...arms.map(t => t.perSuccess ?? 0));
    for (const [i,t] of arms.entries()) {
      const label = node('div',undefined,'bar');
      label.append(node('span',names[i]),node('b',t.missing ? 'Missing usage' :
        !t.first ? 'No verified fixes' : amount(t.perSuccess)));
      const bar = node('progress');
      bar.max = max || 1;
      bar.value = t.perSuccess ?? 0;
      bar.hidden = t.perSuccess === null;
      bar.setAttribute('aria-hidden','true');
      bars.append(label,bar);
    }
  }

  function outcome(t) {
    if (t.first_pass) return node('span','Verified','badge done');
    if (t.working) return node('span','Working only','badge unverified');
    if (t.missing) return node('span','Incomplete','badge');
    return node('span',t.saved ? 'Failed tests' : 'No save','badge');
  }

  function project(a, b, full) {
    const summary = node('summary', undefined, 'pair');
    const details = node('details');
    const title = a.id.slice(-2) + ' · ' + a.language.toUpperCase() + ' · R' + a.round;
    summary.append(node('span', title), outcome(a), outcome(b));
    details.append(summary);
    for (const [i, t] of [a,b].entries()) {
      const parts = [names[i], t.status, t.known_calls + ' known calls', number(t.tokens) + ' tokens'];
      if (t.missing) parts.push(t.problem, 'partial usage', 'tool activity unknown');
      else parts.push(amount(Number(full ? t.full_usd : t.usd)));
      if (!t.missing && t.before_required) parts.push(t.failure_before ? 'failure confirmed before edit' : 'missing initial failure');
      if (t.saved) parts.push(t.pass_after ? 'final pass received' : 'no passing report after last save');
      if (i && !t.missing) parts.push(t.hint_received ? 'hint received' : t.hint_offered ? 'hint not received' :
        t.search ? 'no qualifying edit' : 'no search');
      if (t.exact) parts.push('matched proposed edit exactly');
      details.append(node('p', parts.join(' · ')));
    }
    return details;
  }

  function render() {
    const agent = get('agent').value, language = get('language').value;
    const repeat = Number(get('repeat').value), filter = get('filter').value;
    const key = get('price').value;
    const selected = patchStudy.rows.find(t => t.agent === agent && t.language === language &&
      t.repeat === repeat && t.filter === filter);
    const { a,b,lost,gained,lostWorking,gainedWorking,savings,inconclusive,budget,overBudget } = selected[key];
    const arms = [a,b];
    const size = a.attempts;
    set('change',savings === null ? selected.interrupted ? 'Incomplete cost data' : 'No cost comparison' :
      Math.abs(savings) < 1e-10 ? 'Unchanged' :
      (100*Math.abs(savings)).toFixed(2) + '% ' + (savings > 0 ? 'lower' : 'higher'));
    set('pairs','Verified fixes ' + a.first + ' → ' + b.first + ' of ' + size + ' · Gained ' + gained + ' · Lost ' + lost);
    get('pairs').className = lost ? 'loss' : '';
    const warnings = [];
    if (selected.interrupted) warnings.push('One charge is missing from this round. Counts include only recorded activity.');
    if (budget !== null) warnings.push('The 30% target allows ' + amount(budget) +
      ' total for search. Recorded spend of ' + amount(b.knownSpend) +
      (overBudget ? ' already exceeds it.' : ' leaves the result unresolved.'));
    if (!a.first || !b.first) warnings.push('A setup had no verified fixes. Its cost per success is undefined.');
    if (inconclusive && !selected.interrupted && a.first && b.first) warnings.push('Inconclusive across rounds. Check each round for missing comparisons, reversals or different outcomes on the 30% test.');
    if (lostWorking) warnings.push('Lost ' + lostWorking + ' previously working ' + (lostWorking===1 ? 'fix.' : 'fixes.'));
    set('warning',warnings.join(' '));
    priceBars(arms);
    const stat = (head, fn) => row(head, arms.map(fn));
    get('accuracy').replaceChildren(
      stat('Attempts',t => t.attempts), stat('Saved files',t => t.saved),
      stat('Working fixes',t => t.working),stat('Initial failure seen',t => t.required ? t.confirmedBefore + '/' + t.required : 'N/A'),
      stat('Final test pass seen',t => t.after),stat('First successes',t => t.first), stat('Final successes',t => t.success),
      stat('Accuracy',t => percent(t.first/t.attempts)),stat('Failures',t => t.attempts-t.first));
    set('working','Working fixes gained ' + gainedWorking + ' · Lost ' + lostWorking +
      '. Only the projects requiring a failure before editing count in the initial failure row.');
    get('usage').replaceChildren(
      stat('Calls recorded',t => t.calls),stat('Fresh input',t => number(t.input)),
      stat('Cache reads',t => number(t.cacheRead)),stat('Cache writes',t => number(t.cacheWrite)),
      stat('Output',t => number(t.output)),stat('Known tokens',t => number(t.tokens)),
      stat('Known spend',t => amount(t.knownSpend)),stat('Cost per fix',t => amount(t.perSuccess)),
      stat('Missing usage',t => t.missing));
    set('exposure','Search ran in ' + (b.missing ? 'at least ' : '') + b.searched + ' of ' + size + ' sessions. Hints offered ' + b.offered +
      ' · Received ' + b.shown + ' · Final file identical to a received suggestion ' + b.changedAsSuggested + '.');
    set('overhead',b.probes + ' local checks of original or edited copies took ' + (b.ms/1000).toFixed(2) +
      ' seconds in total. The agent can also find a matching edit independently.');
    const entries = patchStudy.entries.filter(t => t.client === agent && (language === 'all' || language === t.language) &&
      (!repeat || repeat === t.round) && (filter === 'all' || Boolean(t.eligible) === (filter === 'eligible')));
    const original = entries.filter(t => t.setup === 'baseline');
    const pairs = original.map(a => project(a,entries.find(t => t.setup === 'optimized' && t.id === a.id &&
      t.round === a.round),key === 'standard'));
    get('projects').replaceChildren(...pairs);
    set('count',pairs.length + ' pairs');
  }
  for (const id of ['agent','filter','language','repeat','price']) get(id).addEventListener('change', render);
  const {codex,claude} = patchStudy.qualified;
  set('decision', (codex === claude ? (codex ? 'Both agents met' : 'Neither agent qualified for') :
    'Only ' + (codex ? 'Codex' : 'Claude Code') + ' met') +
    ' the 30% savings and accuracy goal across all projects. The search stays optional.');
  screens();
  render();
})();
