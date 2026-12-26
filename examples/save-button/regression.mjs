import assert from 'node:assert/strict';
import test from 'node:test';
import { createSaveButton } from './save.mjs';

test('a later click saves unchanged text again after success', async () => {
  const sent = [];
  const save = createSaveButton(async text => sent.push(text));

  assert.equal(await save('draft'), 1);
  assert.equal(await save('draft'), 2);
  assert.deepEqual(sent, ['draft', 'draft']);
});

test('two buttons can save the same text through the same sender concurrently', async () => {
  const pending = Promise.withResolvers();
  const sent = [];
  const send = text => {
    sent.push(text);
    return pending.promise;
  };
  const left = createSaveButton(send);
  const right = createSaveButton(send);

  const results = Promise.all([left('draft'), right('draft')]);
  await new Promise(setImmediate);
  const started = sent.length;
  pending.resolve('saved');
  assert.deepEqual(await results, ['saved', 'saved']);
  assert.equal(started, 2, 'Both requests must start before either completes.');
  assert.deepEqual(sent, ['draft', 'draft']);
});

test('a second click while a retry is pending sends no extra request', async () => {
  const pending = Promise.withResolvers();
  let attempts = 0;
  const save = createSaveButton(async () => {
    if (++attempts === 1) throw new Error('Offline');
    return pending.promise;
  });

  await assert.rejects(save('draft'), /Offline/);
  const retry = save('draft');
  await new Promise(setImmediate);
  const duplicate = save('draft');
  pending.resolve('recovered');
  const [result] = await Promise.all([retry, duplicate]);
  assert.equal(result, 'recovered');
  assert.equal(attempts, 2, 'Expected one failure and one retry.');
});
