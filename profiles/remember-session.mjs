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
import { meter, reuseMeter } from '../savings/meter.mjs';

export async function rememberSession(agent) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new Error('Reply reuse requires an interactive terminal for ratings. Omit --reuse for piped input.');
  }
  const cwd = process.cwd();
  const options = { encoding: 'utf8', windowsHide: true, timeout: 15000 };
  if (execFileSync('git', ['rev-parse', '--show-prefix'], options).trim()) throw new Error('Run at the Git project root.');
  const version = () => execFileSync(executable(agent), ['--version'], options).trim();
  const initial = version();
  return withHomeSlot(slot => withLocalServer(async endpoint => {
    const live = reuseMeter(meter());
    const store = replyStore({ agent, cwd, version: initial, endpoint, slot, observe: live.observe });
    const clear = () => { store.clear(); live.clear(); };
    const lines = createInterface({ input: process.stdin, output: process.stderr, historySize: 0 });
    try {
      console.error('Local Qwen3 4B · one independent read-only request per line. Paste the relevant data.');
      console.error('Experimental reuse keeps up to 16 approved replies in memory. Each turn starts with a clean client home at the same path.');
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
        process.stdout.write(result.text + '\n');
        return result;
      };
      return await ratedReplies({ lines, ask, log: msg => console.error(msg), prompt: terminalPrompt(lines), clear });
    } finally {
      clear();
      lines.close();
    }
  }, { context: codexContext, warm: true }));
}
