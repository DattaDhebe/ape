import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../compact/transport.mjs';
import { attachment, delivery, pairedDigest } from './attachment.mjs';

// Separate development fixture. Check what *arrived* at the actual client
// boundary with no model calls, edits to real projects or retained prompts.
export const example = {
  request: 'Find the last scheduled departure.',
  files: { 'README.md': 'Weekly timetable.\n' },
  data: Array.from({ length: 9 }, (_, i) => ({ departureHour: i + 8, departureMinute: 30 })),
};

export async function checkStable(open, agent, expected) {
  for (const change of [true, false]) {
    const task = attachment({ ...example, data: change ? example.data : [{ weekly: example.data }] }, true);
    const seen = [];
    for (const arm of ['baseline', 'optimized']) {
      const item = delivery(task, arm);
      if ((item.request !== task.request) !== (change && arm === 'optimized')) throw new Error('Preflight route failed.');
      await open({ agent, item, arm: 'baseline' }, run => bridge({
        agent, model: 'qwen3:4b-instruct', limit: 1, run,
      }, ({ packet, index, reject }) => {
        const { body, hash, topic } = prepare(agent, 'baseline', item, packet, index);
        if (index || hash !== expected || topic !== null) throw new Error('Unexpected tool hash, turn or role.');
        seen.push(pairedDigest(agent, body, item));
        return reject();
      }));
    }
    if (seen.length !== 2 || !seen[0] || seen[0] !== seen[1]) throw new Error('Unmatched initial inputs.');
  }
  console.log(agent, 'verified compact attachment, unchanged control and matched project context.');
}
