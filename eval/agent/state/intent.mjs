import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { handoff, train } from '../../../docs/state/semantic.mjs';
import { source, protocol, primary, practice } from './panel.mjs';
import { testState } from '../../../docs/state/projection.mjs';

// Measure the learned scope check separately from agent accuracy. Preserve
// every false acceptance and every missed request in the reported counts.
export async function validation() {
  const { tasks } = await protocol(primary);
  const training = JSON.parse(await source('training.json'));
  const validation = JSON.parse(await source('intent-check.json'));
  const controls = JSON.parse(await source('controls.json'));
  const all = set => Object.values(set).flatMap(c => [...c.current, ...c.history]);
  const texts = [...all(training), ...all(validation), ...tasks.map(t => t.instruction), ...controls];
  assert.equal(new Set(texts.map(t => t.normalize('NFKC').toLowerCase().trim())).size, texts.length);
  assert.equal(all(training).length, 80);
  assert.equal(all(validation).length, 32);
  const classify = train(training);
  const checked = phrase => {
    const request = phrase + practice.request.slice(practice.instruction.length);
    const result = handoff(request, classify);
    return !!result && tasks.some(t => t.instruction === phrase) &&
      testState(request)?.request === result.request;
  };
  const results = Object.entries(validation).map(([language, phrases]) => {
    const accepts = list => list.filter(t => classify(t) === 'current').length;
    return { language, current: accepts(phrases.current), history: accepts(phrases.history),
      gatedCurrent: phrases.current.filter(checked).length, gatedHistory: phrases.history.filter(checked).length };
  });
  const replay = tasks.map(t => {
    const predicted = handoff(t.request, classify);
    return { id: t.id, same: !!predicted && predicted.request === t.reduced,
      rows: t.entries, kept: predicted?.latest.length ?? t.entries };
  });
  return { results, replay, rejectedControls: controls.filter(t => !checked(t)).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await validation());
}
