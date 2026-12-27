import { inlineFields } from '../docs/fields/inline-fields.mjs';
import { matchesSetup } from './project-answer.mjs';
import { send } from '../eval/agent/route/native.mjs';

// Check the actual native request before considering a local answer. If
// no selection is allowed, give the original packet to the usual provider.
// A local decision also blocks a native retry of the same submission.
export async function inlineAnswer({ agent, cwd, endpoint, request, version }, enable, observe) {
  const selection = enable === true ? inlineFields(request) : null;
  const stop = new Error('Answered from the pasted object.');
  let local = false, sent = false;
  try {
    const result = await send({ agent, cwd, endpoint, request, model: 'qwen3:4b-instruct', inspect(turn) {
      if (local) throw stop;
      if (sent) throw Error('Unexpected second native request.');
      const eligible = (selection || observe) && matchesSetup(turn, cwd, version);
      if (observe) observe(eligible === true);
      if (selection && eligible) {
        local = true;
        throw stop;
      }
      sent = true;
      return turn.original;
    } });
    if (!sent || local) throw Error('Unexpected local delivery.');
    return { text: result.answer, result };
  } catch (err) {
    if (err !== stop || !local || sent) throw err;
    return { text: selection.text, result: null };
  }
}
