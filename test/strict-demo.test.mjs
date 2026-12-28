import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('proof.html');
const script = read('strict.js');
const csv = read('regression.csv').trimEnd().split(/\r?\n/).slice(1).map(line => line.split(','));
const instructions = read('../../examples/proof.md');

test('the launch preview follows the independent grades for every suite and language', () => {
  assert.match(html, /src="regression-data\.js" defer>[\s\S]*src="strict\.js" defer>/);
  assert.doesNotMatch(script, /innerHTML|fetch\(|localStorage|sessionStorage/);
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), m =>
    [m[1], { addEventListener(key, fn) { this[key] = fn; } }]));
  for (const id of ['launch-mode', 'launch-group', 'launch-agent']) {
    ui[id].value = html.split('id="' + id + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  const document = { getElementById: key => ui[key] };
  runInNewContext(read('regression-data.js') + '\n' + script, { document });
  assert.equal(ui['launch-view'].hidden, false);
  assert.equal(ui['launch-tally'].textContent, 'The agent would start on 11 of 18 revisions. 1 defect missed.');
  assert.match(ui.missed.textContent, /Spanish #2 mishandles a trailing backslash/);
  for (const mode of ['both', 'focused', 'before']) {
    ui['launch-mode'].value = mode;
    ui['launch-mode'].change();
    for (const lang of ['all', 'en', 'es', 'fr']) {
      ui['launch-group'].value = lang;
      ui['launch-group'].change();
      const rows = csv.filter(r => lang === 'all' || lang === r[0]);
      const broken = rows.filter(r => r[2] === '0');
      const skip = r => mode !== 'before' && r[mode === 'focused' ? 3 : 4] === '1';
      assert.equal(ui['caught-bar'].max, broken.length);
      assert.equal(ui['caught-bar'].value, broken.filter(r => !skip(r)).length);
      assert.equal(ui['avoided-bar'].max, rows.length - broken.length);
      assert.equal(ui['avoided-bar'].value, rows.filter(r => r[2] === '1' && skip(r)).length);
      assert.equal(Number(ui['launch-tally'].textContent.match(/(\d+) of/)[1]), rows.filter(r => !skip(r)).length);
      assert.equal(ui.missed.textContent === '', !broken.some(skip));
      for (const cli of ['codex', 'claude']) {
        ui['launch-agent'].value = cli;
        ui['launch-agent'].change();
        const preview = ui['launch-command'].textContent;
        assert.ok(preview.includes(cli === 'codex' ? '-- codex exec' : '-- claude -p'));
        assert.ok(preview.includes('--guard check.mjs'));
        assert.doesNotMatch(preview, /--yes/);
        assert.equal(preview.includes('--require-failure'), mode !== 'before');
        assert.equal(preview.includes('--regression regression.mjs'), mode !== 'both');
        if (mode === 'both') assert.ok(instructions.includes(preview));
      }
    }
  }
});
