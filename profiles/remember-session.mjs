import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { withLocalServer } from '../eval/agent/context/cold.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { withHomeSlot } from './home.mjs';
import { codexContext } from './ollama.mjs';
import { terminalPrompt } from './session.mjs';
import { replyStore } from './remember.mjs';
import { ratedReplies } from './remember-ratings.mjs';
import { wordNotice } from './reply-length.mjs';
import { sourceReminder } from './source-notice.mjs';
import { codeBlockReminder, markdownReminder } from './markdown-notice.mjs';
import comparison from '../docs/tail/unchanged.js';
import { trackedSession } from './tracker.mjs';
import { meter, ratedMeter, reuseMeter } from '../savings/meter.mjs';

function client(agent) {
  const cwd = process.cwd();
  const options = { encoding: 'utf8', windowsHide: true, timeout: 15000 };
  if (execFileSync('git', ['rev-parse', '--show-prefix'], options).trim()) throw new Error('Run at the Git project root.');
  const version = () => execFileSync(executable(agent), ['--version'], options).trim();
  return { cwd, version };
}

// Interactive tracking alone needs the rating stream. Pipes and ordinary
// read-only sessions keep the single-turn launcher and its original output.
export async function trackedTerminal(agent, ask, advise) {
  const { cwd, version } = client(agent);
  const initial = version();
  return withLocalServer(async endpoint => {
    const live = ratedMeter(meter());
    const lines = createInterface({ input: process.stdin, output: process.stderr, historySize: 0 });
    console.error('Independent read-only local requests, one per line. Use /exit to finish.');
    try {
      await trackedSession({
        lines: live.lines(lines), advise, log: line => console.error(line), prompt: terminalPrompt(lines),
        async ask(request) {
          let response;
          try { response = await ask({ agent, cwd, version: initial, endpoint, request }); }
          catch (error) { live.record('unknown'); throw error; }
          const { result, status, text } = response;
          live.record('usage', result);
          if (agent === 'codex' && !result.call.developerParts) console.error('Unverified local developer role support.');
          console.error(status);
          const { input, output, cacheRead, cacheWrite, extraCost } = result;
          console.error('Tokens · fresh', input, '· cached', cacheRead, '· cache writes', cacheWrite, '· output', output);
          process.stdout.write(text + '\n');
          return { input, output, cacheRead, cacheWrite, extraCost, delivered: text };
        },
      });
    } finally { lines.close(); }
  }, { context: codexContext, warm: true });
}

export async function rememberSession(agent) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new Error('Reply reuse requires an interactive terminal for ratings. Omit --reuse for piped input.');
  }
  const { cwd, version } = client(agent);
  const initial = version();
  return withHomeSlot(slot => withLocalServer(async endpoint => {
    const ratings = ratedMeter(meter(), { reuse: true });
    const live = reuseMeter(ratings);
    const store = replyStore({ agent, cwd, version: initial, endpoint, slot, observe: live.observe });
    const clear = () => { store.clear(); live.clear(); };
    const lines = createInterface({ input: process.stdin, output: process.stderr, historySize: 0 });
    try {
      console.error('Local Qwen3 4B · one independent read-only request per line. Paste the relevant data.');
      console.error('Experimental reuse keeps up to 16 approved replies in memory. Each turn starts with a clean client home at the same path.');
      const fileNotice = sourceReminder();
      const formatting = markdownReminder();
      const codeBlock = codeBlockReminder();
      const ask = async (request, options) => {
        if (version() !== initial) throw new Error('Client version changed. Start a fresh local session.');
        const result = await live.ask(store, request, options);
        if (result.reused) console.error('Using your previously approved answer. Check that it still applies.');
        else {
          const { input, output, cacheRead, cacheWrite } = result.usage;
          console.error('Tokens · fresh', input, '· cached', cacheRead, '· cache writes', cacheWrite, '· output', output);
        }
        const notice = wordNotice(request, result.text);
        if (notice) console.error(notice);
        const file = fileNotice(request);
        if (file) console.error(file);
        const unchanged = comparison.unchangedNotice(request, result.text);
        if (unchanged) console.error(unchanged);
        const markdown = formatting(request, result.text);
        if (markdown) console.error(markdown);
        const source = codeBlock(request, result.text);
        if (source) console.error(source);
        process.stdout.write(result.text + '\n');
        return result;
      };
      return await ratedReplies({ lines: ratings.lines(lines), ask, log: msg => console.error(msg), prompt: terminalPrompt(lines), clear });
    } finally {
      clear();
      lines.close();
    }
  }, { context: codexContext, warm: true }));
}
