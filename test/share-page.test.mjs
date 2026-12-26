import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const html = read('docs/share/index.html');
const script = read('docs/share/share.js');
const links = {
  project: 'https://github.com/DattaDhebe/ape',
  study: 'https://dattadhebe.github.io/ape/reporter/two-checks.html',
  guides: 'https://dattadhebe.github.io/ape/defer/',
  proof: 'https://dattadhebe.github.io/ape/reporter/proof.html',
};

function render(clipboard, selection) {
  const nodes = {};
  for (const [tag, id] of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    assert.ok(!Object.hasOwn(nodes, id), 'Duplicate ID ' + id);
    nodes[id] = {
      tag, hidden: tag.includes(' hidden'), textContent: '',
      focus() { this.focused = true; },
      addEventListener(name, handler) { this[name] = handler; },
    };
  }
  for (const key of Object.keys(links)) {
    const body = html.split('<span id="' + key + '-text">')[1].split('</p>')[0];
    nodes[key + '-text'].textContent = body.split('</span>')[0];
    nodes[key + '-post'].textContent = body.replace(/<[^>]+>/g, '');
  }
  const document = { getElementById: id => nodes[id], getSelection: () => selection };
  runInNewContext(script, {
    document, navigator: { clipboard }, location: { href: 'https://example.invalid/?text=private#secret' },
  });
  return nodes;
}

test('share page uses local assets and a downloadable public card without tracking or a submit action', () => {
  const base = 'https://dattadhebe.github.io/ape/';
  assert.ok(html.includes('rel="canonical" href="' + base + 'share/"'));
  assert.ok(html.includes('property="og:url" content="' + base + 'share/"'));
  assert.ok(html.includes('property="og:image" content="' + base + 'ape-card.png"'));
  assert.match(html, /id="download" href="\.\.\/ape-card\.png" download="ape-card\.png"/);
  assert.match(html, /name="referrer" content="no-referrer"/);
  assert.match(html, /connect-src 'none'.*form-action 'none'/);
  assert.match(html, /href="\.\.\/#start"/);
  assert.doesNotMatch(html, /<(?:iframe|form|input|textarea)|src="(?:https?:)?\/\/|rel="stylesheet" href="https?:/);
  assert.doesNotMatch(script, /innerHTML|fetch\(|sendBeacon|XMLHttpRequest|window\.open|\.submit\(|localStorage|document\.cookie/);
  assert.doesNotMatch(read('docs/share/share.css'), /@import|url\(/);
});

test('each composer receives exactly its visible public post or link, and copy uses the same draft', async () => {
  const copied = [];
  const nodes = render({ writeText: text => copied.push(text) });
  assert.deepEqual(copied, []);
  for (const [key, url] of Object.entries(links)) {
    const text = nodes[key + '-text'].textContent;
    const post = text + '\n' + url;
    assert.equal(nodes[key + '-post'].textContent, post);
    assert.ok(post.length <= 280);
    assert.equal(nodes[key + '-actions'].hidden, false);
    for (const [network, endpoint, params] of [
      ['linkedin', 'https://www.linkedin.com/sharing/share-offsite/', { url }],
      ['bluesky', 'https://bsky.app/intent/compose', { text: post }],
      ['x', 'https://x.com/intent/tweet', { text, url }],
    ]) {
      const link = nodes[key + '-' + network];
      assert.match(link.tag, /target="_blank" rel="noopener noreferrer" aria-label="/);
      const intent = new URL(link.href);
      assert.equal(intent.origin + intent.pathname, endpoint);
      assert.equal(intent.hash, '');
      assert.deepEqual([...intent.searchParams], Object.entries(params));
    }
    await nodes['copy-' + key].click();
    assert.deepEqual(copied.splice(0), [post]);
    assert.match(nodes[key + '-status'].textContent, /copied/i);
  }
});

test('copy denial selects only the requested draft and gives a manual fallback', async () => {
  let selected;
  const nodes = render({ writeText: async () => { throw new Error('denied'); } },
    { selectAllChildren: body => { selected = body; } });
  await nodes['copy-study'].click();
  assert.equal(selected, nodes['study-post']);
  assert.equal(selected.focused, true);
  assert.match(nodes['study-status'].textContent, /selected/);
  assert.equal(nodes['project-status'].textContent, '');
  const manual = render();
  await manual['copy-project'].click();
  assert.match(manual['project-status'].textContent, /Select the post/);
});

test('draft counts match the published local trial and make no savings promise', () => {
  const nodes = render();
  assert.match(nodes['project-text'].textContent, /Free and MIT-licensed/);
  const study = nodes['study-text'].textContent;
  const { blocks } = JSON.parse(read('eval/agent/two-checks/evidence.json'));
  assert.ok(study.includes(blocks.flatMap(b => b.trials).length + ' local sessions'));
  for (const agent of ['codex', 'claude']) {
    const [standard, short] = ['baseline', 'optimized'].map(arm => blocks
      .filter(b => b.agent === agent && b.arm === arm).flatMap(b => b.trials));
    assert.equal(standard.length, short.length);
    const passed = rows => rows.filter(t => t.pass).length;
    assert.ok(study.includes(agent === 'codex'
      ? 'Codex passed ' + passed(standard) + ' of ' + standard.length + ' tasks with standard settings and ' + passed(short)
      : 'Claude Code went from ' + passed(standard) + ' to ' + passed(short)));
  }
  assert.match(study, /Neither proved a 30% cost saving/);
  const { rows } = JSON.parse(read('eval/agent/deferred/evidence.json'));
  assert.ok(nodes['guides-text'].textContent.includes(rows.length + ' Codex and Claude Code sessions'));
});
