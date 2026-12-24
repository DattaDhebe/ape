'use strict';

function showStalls(data) {
  const el = id => document.getElementById(id);
  const names = { initial: 'First read', readback: 'Read and save', recovery: 'Reminders',
    example: 'Examples', listing: 'File previews', grounded: 'Project rules', contextual: 'References' };
  const definitions = {
    first: 'Any failed tool followed by another model call. This tests how much more is possible if help starts immediately.',
    third: 'Three failures of any kind followed by another model call. This includes different tools and useful failed tests.',
    cycle: 'A closer look after the study. The same tool and result length recur three times, or a sequence of two to four failures repeats twice. These patterns cannot prove the errors were identical.'
  };
  let mode = 'third';
  const percent = value => value === null ? 'Undefined' : (value * 100).toFixed(1) + '%';
  function update() {
    for (const key of Object.keys(definitions)) el(key).setAttribute('aria-pressed', String(key === mode));
    el('definition').textContent = definitions[mode];
    const agent = el('agent').value;
    const workload = el('workload').value;
    const repeat = Number(el('repeat').value);
    const rate = el('cache').value === 'observed' ? 0 : 1;
    let reached = 0, seen = 0, failed = 0, unknown = 0, interrupted = false;
    el('outcomes').replaceChildren();
    for (const [key, name] of Object.entries(names)) {
      const row = data.cases[key][agent][workload][repeat];
      const result = row[mode];
      reached += result.exposed;
      seen += row.attempts;
      failed += result.failed;
      unknown += row.unknown;
      interrupted ||= row.interrupted;
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      const link = document.createElement('a');
      link.href = 'https://github.com/DattaDhebe/ape/tree/main/eval/agent/' + key;
      link.textContent = name + (row.interrupted ? ' †' : '');
      th.append(link);
      tr.append(th);
      for (const value of [row.successes + ' / ' + row.attempts, result.exposed, result.failed,
        percent(result.share[rate]), percent(result.best[rate])]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      el('outcomes').append(tr);
    }
    el('finding').textContent = reached + ' of ' + seen + ' sessions reached this point with a model call remaining. ' +
      (reached ? failed + ' of those attempts failed.' : 'This change could not reach any recorded attempt.') +
      (unknown ? ' Missing usage prevents checking ' + unknown + ' other ' +
        (unknown === 1 ? 'attempt.' : 'attempts.') : '');
    el('missing').hidden = !interrupted;
  }

  for (const key of Object.keys(definitions)) el(key).addEventListener('click', () => {
    mode = key;
    update();
  });
  for (const id of ['agent', 'workload', 'repeat', 'cache']) el(id).addEventListener('input', update);
  let step = 0;
  function advance() {
    if (step >= 4) return;
    const li = document.createElement('li');
    step++;
    li.textContent = step < 4 ? 'File check failed. The build manifest is missing.' :
      'File check passed. The build manifest is ready.';
    if (step === data.warningAt) {
      const strong = document.createElement('strong');
      strong.textContent = data.advice;
      li.append(strong);
    }
    el('trace').append(li);
    el('step').disabled = step === 4;
  }

  el('step').addEventListener('click', advance);
  el('reset').addEventListener('click', () => {
    step = 0;
    el('trace').replaceChildren();
    advance();
  });
  advance();
  update();
  el('fallback').hidden = true;
  el('dashboard').hidden = el('practice').hidden = false;
}

if (typeof stalls !== 'undefined') showStalls(stalls);
