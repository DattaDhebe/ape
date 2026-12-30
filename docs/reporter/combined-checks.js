(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const select = id => $(id).value;
  const names = { baseline:'Manual', save:'On save', both:'Read + save', observed:'After failure', pair:'Two examples',
    en:'English', es:'Spanish', fr:'French' };
  const number = value => value.toLocaleString('en-US');
  const usd = value => value === null ? 'Undefined' : '$' + value.toFixed(6);
  const pct = value => value === null ? 'Undefined' : Math.abs(value) < 1e-8 ? 'No change' :
    (100*Math.abs(value)).toFixed(1) + '% ' + (value > 0 ? 'lower' : 'higher');
  const node = (tag, text, style) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (style) el.className = style;
    return el;
  };
  function tableRow(name, values) {
    const row = node('tr');
    const heading = node('th', name);
    heading.scope = 'row';
    row.append(heading, ...values.map(s => node('td',s)));
    return row;
  }
  function draw() {
    const agent = select('agent'), repeat = Number(select('round')), filter = select('filter');
    const full = select('rate') === 'full';
    const view = window.apeChecks.views.find(t => t.agent === agent && t.filter === filter && t.repeat === repeat);
    const { arms, pairs } = view;
    const setups = arms.pair ? ['baseline','pair'] : Object.keys(arms);
    const group = setups.map(s => arms[s]);
    const cost = a => full ? a.full : a.perSuccess;
    const savings = pair => full ? pair.full : pair.savings;
    const denom = arms.baseline.attempts;
    const top = Math.max(...group.map(v => cost(v) ?? 0));
    $('status').textContent = denom + (denom === 1 ? ' attempt' : ' attempts') +
      ' per setup · Estimated USD per verified repair';
    const charts = $('charts');
    charts.replaceChildren();
    for (const key of setups) {
      const a = arms[key], value = cost(a);
      const line = node('div',undefined,'measure '+key);
      const label = node('div',undefined,'bar');
      const priceLabel = arms.pair && a.missing ? 'Usage incomplete' : usd(value);
      label.append(node('strong',names[key]),node('strong',priceLabel));
      const track = node('progress');
      track.setAttribute('aria-label', names[key] + ' cost per verified repair');
      track.max = top || 1;
      track.value = value ?? 0;
      track.setAttribute('aria-valuetext',priceLabel);
      if (value === null) track.setAttribute('data-unpriced','');
      const pair = pairs.find(p => p.right === key && p.left === 'baseline');
      const details = node('div',undefined,'bar');
      details.append(node('span',a.success + ' / ' + denom + ' verified'));
      if (pair) {
        const change = savings(pair);
        details.append(node('span',change === null ? 'No comparable price' : pct(change) + ' vs manual',
          change === null || change === 0 ? '' : change > 0 ? 'lower' : 'higher'));
      }
      line.append(label,track,details);
      if (pair) {
        const note = pair.gained + ' gained, ' + pair.lost + ' lost';
        line.append(node('p', note + ' · ' + (pair.result === 'Miss' ? 'Below pilot criteria' : pair.result)));
      }
      charts.append(line);
    }
    const known = (v,n) => (v.missing ? '≥' : '') + number(n);
    const stats = [
      ['Working repairs', a => known(a,a.working)],
      ['Verified repairs', a => a.first + ' / ' + denom],
      ['Starting failure seen when required', a => a.required ? known(a,a.confirmedBefore)+' / '+a.required : '—'],
      ['Final pass seen', a => known(a,a.after)],
      ['Model calls', a => known(a,a.calls)],
      ['Test runs', a => known(a,a.tests)],
      ...(arms.pair ? [
        ['Sessions with sharing authorized', a => number(a.authorized)],
        ['Sessions with examples seen', a => a === arms.baseline ? '0' : known(a,a.shown)],
        ['Model inputs with examples', a => a === arms.baseline ? '0' : known(a,a.pairedCalls)],
        ['Incomplete sessions', a => number(a.incomplete)],
        ['Failed attempts', a => number(a.attempts - a.success)],
      ] : [['Automatic runs', a => known(a,a.automatic)]]),
      ...(arms.observed ? [
        ['Sessions with checks enabled', a => known(a,a.enabled)],
        ['Sessions with automatic pass seen', a => known(a,a.shown)],
        ['Hidden failed checks', a => known(a,a.hidden)],
        ['Reports seen', a => known(a,a.received)],
        ['Verified under earlier grouping', a => known(a,a.grouped)],
      ] : []),
      ['Fresh input', a => known(a,a.input)],
      ['Cached input', a => known(a,a.cacheRead)],
      ['Output tokens', a => known(a,a.output)],
      ['Total tokens', a => known(a,a.tokens)],
      ['Estimated spend', a => (a.missing ? '≥' : '') + usd(full ? a.knownFull : a.knownSpend)],
    ];
    $('usage').replaceChildren(...stats.map(([label,fmt]) => tableRow(label,group.map(fmt))));
    const extra = pairs.find(p => p.left === 'save');
    const delta = extra && savings(extra);
    const note = arms.pair && group.some(a => a.missing) ?
      'Incomplete records prevent a full comparison of working repairs.' :
      arms.observed || arms.pair ?
      'Working repairs vs manual · '+pairs[0].gainedWorking+' gained, '+pairs[0].lostWorking+' lost.' :
      delta === null ? 'The extra read check has no comparable price per verified repair.' :
      'Read + save vs on save alone · ' + pct(delta) + ' per verified repair.';
    $('limit').textContent = note + (group.some(a => a.missing) ?
      ' A missing charge makes the affected estimates incomplete. ≥ marks known minimums.' :
      arms.pair && view.interrupted ?
      ' A missing charge elsewhere in the same round prevents a cost comparison.' :
      ' A setup with no verified repair has no unit price.');
    const matched = window.apeChecks.trials.filter(t => {
      if (agent !== t.agent || repeat && repeat !== t.round) return false;
      if (filter.startsWith('omit-')) return t.project !== filter.slice(-2);
      if (filter === 'before' || filter === 'final') return t.requiresBefore === (filter === 'before');
      return filter === 'all' || filter === t.language;
    });
    const projects = $('projects');
    projects.replaceChildren();
    for (const t of matched.filter(t => t.arm === 'baseline')) {
      const attempts = setups.map(arm => matched.find(x => x.project === t.project && x.round === t.round && x.arm === arm));
      const detail = node('details');
      const count = attempts.filter(a => a.first).length;
      detail.append(node('summary',t.project+' · '+names[t.language]+' · Round '+t.round+' · '+count+'/'+setups.length+' verified'));
      detail.append(node('p',t.requiresBefore ? 'Tests required before and after editing.' : 'Only the final test was required.'));
      for (const a of attempts) {
        const row = node('div',undefined,'attempt');
        const label = a.status === 'limit' ? 'Call limit reached' : a.status === 'exit' ? 'Exited early' : a.outcome;
        row.append(node('strong',names[a.arm]),node('span',label,a.first ? 'lower':'higher'));
        const price = full ? a.full : a.estimated;
        row.append(node('span',price ? a.calls + ' calls · '+number(a.tokens)+' tokens · '+usd(Number(price)) :
          'Incomplete usage · '+a.calls+' metered calls · ≥'+number(a.tokens)+' tokens'));
        if (a.working !== null) {
          const evidence = [a.working ? 'Working fix' : 'No working fix'];
          if (t.requiresBefore) evidence.push(a.before ? 'saw starting failure' : 'missed starting failure');
          evidence.push(a.after ? 'saw final pass' : 'no final pass seen');
          if (a.arm === 'observed') evidence.push(a.enabled ?
            a.automatic+' automatic checks'+(a.sawAutomaticPass ? ', saw pass' : '') : 'manual checks only');
          if (arms.observed && a.groupedVerified !== a.first) evidence.push('grade changes under earlier grouping');
          if (a.arm === 'pair') {
            if (!a.authorized) evidence.push('sharing withheld');
            else if (a.pairAt === null) evidence.push('sharing authorized, examples not shown');
            else evidence.push('examples first seen on call '+a.pairAt,
              a.pairedCalls+(a.pairedCalls === 1 ? ' input' : ' inputs')+' with examples');
          }
          row.append(node('small',evidence.join(' · ')));
        }
        detail.append(row);
      }
      projects.append(detail);
    }
  }
  if (!window.apeChecks) {
    $('status').textContent = 'The comparison data could not load. Use the CSV or the study link below.';
    return;
  }
  for (const id of ['agent','rate','filter','round']) $(id).addEventListener('change',draw);
  draw();
})();
