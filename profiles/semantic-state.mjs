import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { readText, sha256 } from '../eval/run.mjs';
import { directGuides } from './installed-policy.mjs';
import { projectState } from './test-state.mjs';
import { train } from '../docs/state/semantic.mjs';
import { candidate } from '../docs/state/model.mjs';
import { answerState } from '../docs/state/answer.mjs';
import { decision, labels, reasons } from '../docs/state/metrics.mjs';

// The release embeds public measurements. No per-project measurements,
// environment variables or request text can add a supported combination.
const expected = '4554398df0f9633d203d03da203383dc10fbf5dec2cbe6c3aa0c6b0850bc5031';
const local = path => readText(new URL(path, import.meta.url));
const files = ['state-results.json', '../eval/agent/state/training.json', '../docs/state/semantic.mjs',
  '../docs/state/projection.mjs', '../docs/state/model.mjs', '../docs/state/metrics.mjs',
  '../docs/state/evidence.mjs', 'test-state.mjs'];

const fingerprint = texts => sha256(JSON.stringify(texts.map(sha256)));

export async function runtimeDigest() {
  return fingerprint(await Promise.all(files.map(local)));
}

export async function release() {
  const content = await Promise.all(files.map(local));
  if (fingerprint(content) !== expected) throw Error('Unverified state data.');
  const data = JSON.parse(content[0]);
  const replay = data.intent.replay;
  if (replay.length !== 8 || replay.some(t => t.same !== true) || data.intent.rejectedControls !== 16) {
    throw Error('State decisions changed.');
  }
  return { data, classify: train(JSON.parse(content[1])) };
}

export { candidate };

export async function selectState({ agent, version, cwd, request }) {
  try {
    if (!['codex', 'claude'].includes(agent) || typeof request !== 'string' ||
        !request.includes('\n') || request.length > 24000) return null;
    const current = await release();
    const { data } = current;
    const profile = data.profiles[agent];
    if (profile.version !== version || !decision(data, agent).eligible) return null;
    const projected = candidate(request, current);
    if (!projected) return null;
    const guide = await local('coding.md');
    if (sha256(guide.trim()) !== profile.guide || !await directGuides(cwd, guide)) return null;
    // Exclude additional local Codex instructions or settings as well.
    for (const name of ['.codex', 'AGENTS.local.md']) {
      try { await lstat(join(cwd, name)); return null; }
      catch (e) { if (e.code !== 'ENOENT') return null; }
    }
    return { inspect: event => event.agent === agent && event.request === request ?
      projectState(event, version, profile) : event.original, runs: projected.runs };
  } catch {
    return null;
  }
}

export async function stateCommand(command) {
  const current = await release();
  if (command === '--state-status') {
    const { data } = current;
    console.log('Local Qwen3 4B Instruct · latest failing test paths only');
    for (const agent of ['codex', 'claude']) {
      const result = decision(data, agent);
      console.log(labels[agent], data.profiles[agent].version, '·', result.eligible ? 'Eligible' : 'Off', '·', reasons[result.reason]);
    }
    console.log('Pi, Qwen Code and OpenCode · benchmark only. Other models · off.');
    console.log('The active client, project, model build and wording are checked again on the request.');
    return;
  }
  if (!['--state-preview', '--state-answer'].includes(command)) throw Error('Unknown state command.');
  if (process.stdin.isTTY) throw Error('Pipe a request and its PASS/FAIL log to ' + command + '.');
  let input = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) {
    input += chunk;
    if (input.length > 24002) throw Error('State input accepts at most 24,000 characters plus a final newline.');
  }
  if (command === '--state-answer') {
    const result = answerState(input, current);
    if (!result) throw Error('No local answer. Check the question and complete run order with --state-preview. No model call.');
    const { state, answer } = result;
    console.error('Local answer · ' + state.failures + ' failing of ' + state.latest.length +
      ' suites in run ' + state.runs + '. No model call or savings credited.');
    process.stdout.write(answer);
    return;
  }
  const request = input.replace(/\r?\n$/, '');
  const state = candidate(request, current);
  if (!state) {
    console.error('Preview · kept the full request. No model call.');
    process.stdout.write(input);
    return;
  }
  console.error('Preview only · ' + state.runs + ' runs → 1 · ' + state.latest.length + ' suites. No model call or savings credited.');
  process.stdout.write(state.request + input.slice(request.length));
}
