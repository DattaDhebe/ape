(() => {
  'use strict';
  if (typeof regressionRows === 'undefined' || regressionRows.length !== 18) return;
  const byId = id => document.getElementById(id);
  const modes = {
    both: '--test all.mjs --require-failure --guard suite.mjs --guard regression.mjs',
    focused: '--test suite.mjs --require-failure --regression regression.mjs',
    before: '--test suite.mjs --before --regression regression.mjs',
  };
  const labels = { en: 'English', es: 'Spanish', fr: 'French' };
  function meter(id, n, total, action) {
    byId(id).textContent = n + ' of ' + total + ' ' + action;
    const bar = byId(id + '-bar');
    bar.max = total;
    bar.value = n;
  }
  function render() {
    const mode = byId('launch-mode').value;
    const group = byId('launch-group').value;
    const rows = regressionRows.filter(r => group === 'all' || r.language === group);
    const skipped = rows.filter(r => mode !== 'before' && r[mode]);
    const missed = skipped.filter(r => !r.independent);
    const broken = rows.filter(r => !r.independent).length;
    meter('caught', broken - missed.length, broken, 'launched');
    meter('avoided', skipped.length - missed.length, rows.length - broken, 'skipped');
    byId('launch-tally').textContent = 'The agent would start on ' + (rows.length - skipped.length) + ' of ' +
      rows.length + ' revisions. ' + missed.length + (missed.length === 1 ? ' defect' : ' defects') + ' missed.';
    const edits = missed.map(r => labels[r.language] + ' #' + r.revision);
    if (edits.length === 1 && edits[0] === 'Spanish #2') {
      byId('missed').textContent = 'Spanish #2 mishandles a trailing backslash even though both suites pass.';
    } else {
      byId('missed').textContent = edits.length ? 'Missed edits include ' + edits.join(', ') + '.' : '';
    }
    const cli = byId('launch-agent').value === 'codex' ? 'codex exec' : 'claude -p';
    byId('launch-command').textContent = 'npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs ' +
      modes[mode] + ' --guard check.mjs -- ' + cli + ' "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."';
  }
  for (const id of ['launch-mode', 'launch-group', 'launch-agent']) byId(id).addEventListener('change', render);
  render();
  byId('launch-view').hidden = false;
})();
