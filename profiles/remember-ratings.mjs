import { estimate, prices } from './tracker.mjs';
import { rejectionMonitor, repeatNote } from './rejection.mjs';

const money = n => n === null ? 'unavailable' : '$' + n.toFixed(8);
const rate = (n, total) => total ? n + '/' + total : 'unrated';
const ratings = ['/pass', '/keep', '/fail', '/retry'];

// The session store checks the exact request and context. Keep only counters,
// the current task, its rating actions and one rejection monitor here.
export async function ratedReplies({ lines, ask, log, prompt, clear }) {
  let tasks = 0, attempts = 0, calls = 0, reused = 0, first = 0, passed = 0, spend = 0;
  let pending = '', retry = false, actions, observe;
  function summary() {
    return { tasks, attempts, calls, reused, first, passed, unrated: Number(!!pending), spend,
      costPerSuccess: !pending && spend !== null && passed ? spend / passed : null };
  }
  function report() {
    const { costPerSuccess, unrated } = summary();
    log('Tasks ' + tasks + ' · attempts ' + attempts + ' · calls ' + calls + ' · reused ' + reused +
      ' · first pass ' + rate(first, tasks - (retry ? 0 : unrated)) +
      ' · eventual pass ' + rate(passed, tasks - unrated) + (unrated ? ' · 1 unrated' : ''));
    log('Estimated total ' + money(spend) + ' · per success ' + money(costPerSuccess));
  }
  const next = () => prompt(pending ? '/pass · /keep · /fail · /retry > ' : 'Task > ');
  async function* read() {
    next();
    for await (const line of lines) {
      yield line;
      next();
    }
  }

  try {
    log(prices);
    log('Rate every reply, including repeats. /pass accepts it. /keep also saves it in memory for this session.');
    log('Use /keep only for checked, self-contained answers that stay valid over time.');
    log('/fail rejects the reply. /retry rejects it and asks again. /forget clears saved replies. /exit ends the session.');
    for await (const line of read()) {
      const cmd = line.trim();
      if (!cmd) continue;
      if (cmd === '/exit') break;
      if (cmd === '/forget') {
        clear();
        actions = undefined;
        observe = pending ? rejectionMonitor() : undefined;
        log('Saved replies cleared.' + (pending ? ' The current reply still needs a rating and cannot be saved.' : ''));
        continue;
      }
      if (!pending) {
        if (ratings.includes(cmd)) {
          log('Enter a task first.');
          continue;
        }
        tasks++;
        pending = line;
        observe = rejectionMonitor();
      } else {
        if (!ratings.includes(cmd)) {
          log('Use /pass, /keep, /fail, /retry, /forget or /exit. No new request sent.');
          continue;
        }
        if (cmd === '/fail' || cmd === '/retry') {
          actions?.forget();
        } else {
          if (cmd === '/keep') log(actions?.keep() === true ?
            'Reply saved for this session.' : 'Rated correct. Reply was not saved.');
          if (!retry) first++;
          passed++;
        }
        actions = undefined;
        retry = cmd === '/retry';
        if (!retry) {
          pending = '';
          observe = undefined;
          report();
          continue;
        }
      }

      attempts++;
      // Charge a failed provider attempt as unknown. Only a confirmed
      // replay can replace a call with a zero-cost delivery.
      calls++;
      const answer = await ask(pending, { retry });
      if (typeof answer?.text !== 'string' || typeof answer.keep !== 'function' ||
          typeof answer.forget !== 'function' || typeof answer.reused !== 'boolean') {
        throw new Error('Invalid reply from the local session.');
      }
      if (answer.reused) {
        if (retry || answer.usage !== null || !answer.text.trim()) throw new Error('Invalid replay from the local session.');
        calls--;
        reused++;
        log('Reused reply · no model call.');
      } else {
        const charge = estimate(answer.usage);
        const total = spend === null || charge === null ? null : spend + charge;
        spend = Number.isFinite(total) ? total : null;
        log('Estimated turn cost · ' + money(charge));
      }
      actions = { keep: answer.keep, forget: answer.forget };
      if (observe(answer.text)) log(repeatNote);
    }
    if (pending) report();
    return summary();
  } catch (error) {
    spend = null;
    pending = '';
    report();
    throw error;
  } finally {
    clear();
  }
}
