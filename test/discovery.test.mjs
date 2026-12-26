import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const base = 'https://dattadhebe.github.io/ape/';
const github = 'https://raw.githubusercontent.com/DattaDhebe/ape/main/';

test('every canonical demo has one entry in the published sitemap', () => {
  const pages = readdirSync(new URL('docs/', root), { recursive: true })
    .filter(p => p.endsWith('.html')).map(p => p.replaceAll('\\', '/'));
  const canonical = [];
  for (const path of pages) {
    const url = read('docs/' + path).match(/rel="canonical" href="([^"]+)"/)?.[1];
    if (url) {
      assert.equal(url, base + path.replace(/index\.html$/, ''));
      canonical.push(url);
    }
  }
  const actual = Array.from(read('docs/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.deepEqual(actual.sort(), canonical.sort());
});

test('agent discovery file points to existing public documentation, rules and examples', () => {
  const guide = read('docs/llms.txt');
  assert.match(guide, /^# APE · Agent Prompt Engineer/);
  const links = Array.from(guide.matchAll(/^- \[.*?\]\((.*?)\)/gm), m => m[1]);
  assert.ok(links.length >= 8);
  assert.ok(links.includes(base + 'length/target.html'));
  assert.ok(links.includes(base + 'reporter/preview.html'));
  for (const href of links) {
    if (href === 'https://github.com/DattaDhebe/ape') continue;
    let path;
    if (href.startsWith(github)) {
      path = href.slice(github.length);
    } else {
      assert.ok(href.startsWith(base), href);
      path = 'docs/' + href.slice(base.length).split('#')[0];
      if (path.endsWith('/')) path += 'index.html';
      assert.ok(path.endsWith('.html'), href);
    }
    assert.ok(path && !path.includes('..') && existsSync(new URL(path, root)), href);
  }
  for (const path of ['index.html', 'reporter/two-checks.html', 'length/target.html', 'reporter/preview.html']) {
    const page = read('docs/' + path);
    assert.match(page, /rel="describedby" href="[^"]*llms\.txt"/);
    assert.ok(page.includes('property="og:image" content="' + base + 'ape-card.png"'));
  }
  assert.ok(read('docs/index.html').includes('href="' + base + 'share/"'));
  assert.equal(JSON.parse(read('package.json')).version, JSON.parse(read('.claude-plugin/plugin.json')).version);
});
