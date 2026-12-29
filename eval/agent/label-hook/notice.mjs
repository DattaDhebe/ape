// Retrospective check only. Feed recorded complete answers to the real
// tracking path with one fresh reminder state per independent session.
import { pathToFileURL } from 'node:url';
import { trackedAsk } from '../../../ask.mjs';
import { markdownReminder } from '../../../profiles/markdown-notice.mjs';
import { protocol, readBlock } from './run.mjs';
import { published } from './report.mjs';

export async function noticeReplay() {
  const study = await protocol();
  const { trials } = await published();
  const notes = [];
  for (const b of study.blocks) {
    const { agent, repeat, arm } = b;
    const raw = await readBlock(study, b);
    for (const t of raw.trials) {
      const item = study.items.find(x => x.id === t.id);
      const score = trials.find(s => s.agent === agent && s.repeat === repeat && s.arm === arm && s.id === item.id);
      if (score.status !== t.status) throw Error('Wrong attempt.');
      if (t.status !== 'complete') continue;
      const request = item.request;
      const original = { text: t.answer, result: t.calls, status: 'Recorded.' };
      let calls = 0;
      const response = await trackedAsk(async () => { calls++; return original; })({ request });
      if (response.text !== original.text || response.result !== original.result || calls !== 1) throw Error('Changed replay.');
      const note = markdownReminder()(request, t.answer);
      if (!!note !== response.status.includes('Markdown ·') ||
          note && !response.status.endsWith(note)) throw Error('Unexpected advice.');
      if (note) notes.push(score);
    }
  }
  return { attempted: trials.length, complete: trials.filter(t => t.status === 'complete').length,
    notices: notes.length, wrappedCorrect: notes.filter(t => t.grade === 'wrappedCorrect').length,
    distinct: new Set(notes.map(t => t.id)).size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(await noticeReplay()); } catch { throw Error('Check the original private label trial.'); }
}
