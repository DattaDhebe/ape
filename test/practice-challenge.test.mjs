import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('docs/index.html');
const app = read('docs/app.js');
const practice = app.slice(app.indexOf('function practiceResult('), app.indexOf('for (const name of modes) {', app.indexOf('function renderPractice(')));

function fixture(hash) {
  const nodes = {};
  const labels = [];
  const downloads = [];
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) {
    nodes[id] = {
      dataset: {}, classList: { toggle(name, enabled) { nodes[id][name] = enabled; } },
      setAttribute(name, value) { this[name] = value; },
      removeAttribute(name) { delete this[name]; },
      replaceChildren(...options) { this.options = options; },
    };
  }
  const translations = [];
  for (const [, tag, es, en] of html.matchAll(/<([^<>]+) data-es="([^"]+)">([^<]+)</g)) {
    const node = nodes[tag.match(/id="([^"]+)"/)?.[1]] ?? {};
    node.textContent = en;
    node.dataset = { es };
    translations.push(node);
  }
  nodes.exercise.querySelectorAll = () => translations;
  nodes.startAgent.value = 'all';
  nodes.startAgent.options = ['all', 'custom'].map(value => ({ value, cloneNode() { return { value }; } }));
  nodes.practiceCard.getContext = () => ({
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, lineTo() {}, stroke() {},
    fillText(value) { labels.push(value); },
  });
  nodes.practiceCard.toBlob = (fn, type) => fn({ type });
  const context = {
    el: id => nodes[id], text: (id, value) => { nodes[id].textContent = value; },
    document: {}, location: { hash, href: 'file:///private/path?draft=secret' + hash },
    downloadFile: (name, blob) => downloads.push([name, blob.type]),
  };
  runInNewContext(read('docs/workbench.js') + '\n' + practice, context);
  context.renderPractice();
  return { nodes, context, labels, downloads };
}

test('both direct links focus the exercise and translate instructions, with a route back to setup', () => {
  const { nodes, context } = fixture('#practice/es');
  assert.equal(nodes.start.challenge, true);
  assert.equal(nodes.practiceChoice.hidden, false);
  assert.match(nodes.practicePrompt.textContent, /doble clic/);
  assert.equal(nodes.practiceLanguage.href, '#practice');
  nodes.startAgent.value = 'custom';
  context.renderPractice();
  assert.match(nodes.practiceAdvice.textContent, /solo a ape\//);
  context.location.hash = '#practice';
  context.renderPractice();
  assert.equal(nodes.start.challenge, true);
  assert.match(nodes.practicePrompt.textContent, /double-click/);
  assert.equal(nodes.practiceLanguage.href, '#practice/es');
  context.location.hash = '#start';
  context.renderPractice();
  assert.equal(nodes.start.challenge, false);
  assert.equal(nodes.practiceChoice.hidden, true);
});

test('completion is self-reported and the localized card shares only a fixed public link', () => {
  for (const lang of ['en', 'es']) {
    const route = lang === 'es' ? '#practice/es' : '#practice';
    const { nodes, labels, downloads } = fixture(route);
    assert.equal(nodes.practiceResult.hidden, true);
    nodes.savePractice.onclick();
    assert.deepEqual(downloads, []);
    nodes.practicePassed.checked = true;
    nodes.practicePassed.onchange();
    assert.equal(nodes.practiceResult.hidden, false);
    const post = nodes.practicePost.textContent;
    assert.ok(post.endsWith('https://dattadhebe.github.io/ape/' + route));
    assert.ok(post.length < 280);
    assert.doesNotMatch(post + labels.join(' '), /secret|private|file:/);
    assert.ok(labels.includes(lang === 'es' ? 'Resultado autodeclarado' : 'Self-reported result'));
    assert.equal(labels.filter(label => label === 'PASS').length, 2);
    nodes.savePractice.onclick();
    assert.deepEqual(downloads, [[lang === 'es' ? 'ape-reto.png' : 'ape-challenge.png', 'image/png']]);
    nodes.practicePassed.checked = false;
    nodes.practicePassed.onchange();
    assert.equal(nodes.practiceResult.hidden, true);
    assert.equal(nodes.practicePost.textContent, '');
  }
});

test('copyable announcement still works without a canvas', () => {
  const { nodes } = fixture('#practice');
  nodes.practiceCard.getContext = () => null;
  nodes.practicePassed.checked = true;
  nodes.practicePassed.onchange();
  assert.equal(nodes.savePractice.hidden, true);
  assert.match(nodes.practicePost.textContent, /completed the APE challenge/);
});
