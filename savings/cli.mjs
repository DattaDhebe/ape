import { parseArgs } from 'node:util';
import { history } from './history.mjs';
import { display, meter } from './meter.mjs';
import { readNative } from './native.mjs';

const help = `Usage: ape savings [--json | --live | --from codex|claude|usage]
       ape savings enable [--live] [--rates 1,4,0.10,1.25]
       ape savings disable
       ape savings clear --yes

Run in the same folder as your APE session. Enable once to save numeric
receipts and ratings locally under ~/.ape/savings-v1. No prompt or reply history.
Interactive ask --track shows first and eventual passes and cost per success.
When cache pricing changes the estimate, compare the same successes at full input price.
Week starts Monday. Month starts on the 1st. Both use local time.
Rates per million in USD are fresh input, output, cache reads, cache writes.
Changing rates reprices the whole report. These estimates are not invoices.
--live shows the latest turn and session, weekly and monthly savings locally.
Stop the read-only dashboard with Ctrl+C.
--from passes through a native JSON event stream, with totals on stderr.
Use --from usage for one JSON object per line with separate input, output,
cacheRead and cacheWrite counts and optional extraCost in USD.
APE prices skipped calls only for exact approved reply reuse in ask.
Provider cache discounts and write premiums are independent of APE.`;

function parsePrices(text) {
  if (text === undefined) return;
  const parts = text.split(',');
  if (parts.length !== 4 || !parts.every(s => /^(?:0|[1-9]\d*)(?:\.\d{1,10})?$/.test(s) && Number(s) <= 1e6)) {
    throw Error('Expected four nonnegative USD rates per million tokens.');
  }
  const [input, output, cacheRead, cacheWrite] = parts.map(Number);
  return { input, output, cacheRead, cacheWrite };
}

export async function savings(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) return console.log(help);
  const { values, positionals, tokens } = parseArgs({ args, allowPositionals: true, tokens: true, options: {
    rates: { type: 'string' }, yes: { type: 'boolean' }, json: { type: 'boolean' },
    live: { type: 'boolean' }, from: { type: 'string' },
  } });
  const flags = Object.keys(values);
  const [command] = positionals;
  const allowed = command === 'enable' ? flags.every(key => key === 'live' || key === 'rates') : flags.length <= 1;
  if (positionals.length > 1 || !allowed || tokens.length !== positionals.length + flags.length) throw Error(help);
  const store = history();
  if (command === 'enable') {
    store.configure(true, parsePrices(values.rates));
    console.log('Local savings history enabled here.' +
      (values.live ? ' Use another terminal in this folder to record turns.' : ' Run ape savings --live to open the dashboard.') +
      '\nUse ape ask, ape fields or pipe native events to ape savings --from codex|claude|usage.');
  } else if (command === 'disable' && !flags.length) {
    store.configure(false);
    console.log('History off. Saved totals remain until you run ape savings clear --yes.');
    return;
  } else if (command === 'clear' && values.yes) {
    store.clear();
    console.log('Cleared saved counters for this folder. The tracking preference is unchanged.');
    return;
  } else if (positionals.length || values.yes || values.rates !== undefined) throw Error(help);

  if (values.from !== undefined) {
    if (!['codex', 'claude', 'usage'].includes(values.from)) throw Error(help);
    const live = meter({ storage: store });
    return readNative(values.from, process.stdin, process.stdout, usage => {
      live.record(usage ? 'usage' : 'unknown', usage);
    });
  }
  const report = store.report();
  if (values.live) {
    const { dashboard } = await import('./dashboard.mjs');
    const { url } = await dashboard(store);
    console.log('Open this local savings dashboard. Press Ctrl+C to stop.\n' + url);
    if (!report.enabled) console.log('History is off. Run ape savings enable here in another terminal to record new turns.');
    return;
  }
  console.log(values.json ? JSON.stringify(report) : display(report, { latest: true }));
}
