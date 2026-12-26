import { parseFields as simple, copyFields as copy } from './project.mjs';

// This grammar only builds a query for our local reader. Its output must
// never replace a request sent to the agent. Every clause must match.
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const amount = word => !word ? null : Number(word) || numbers.indexOf(word.toLowerCase());
const marker = /(?:^| )(["'\x60]?)((?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9_-]*\.json)\1(?=$|[,: .?])/g;
const lookup = /^(?:find|select|locate|look up|take|use|for) (?:the )?(?:(?:row|object|record|entry|item|team|task|event|user|class|package|release|service|product|route|job|book|project|order|device|ticket) )?(?:where |whose |with )(.+?)[.,] (.+)$/i;
const output = /(?:[.,?] | )(?:please )?(?:(?:just |only )?(?:give(?: me)?|send(?: me)?|provide|return|output|print|show(?: me)?|reply(?: with)?|respond(?: with)?|use) )?(?:only |just )?(?:(?:those|these|the|both)(?: ([a-z0-9]+))? (?:keys|fields|values|properties) )?(?:as |in )?(?:only |just )?(?:the |a |one |a single )?(?:flat |raw |plain |valid |single )?json(?: object)?(?: only)?$/i;
const command = /^(?:return|give(?: me)?|send(?: back| me)?|output|provide|extract|pull|get(?: me)?|list|show(?: me)?|print|report|read|fetch|respond with|reply with|what (?:are|is)|i (?:need|want))(?: only| just)? /i;
const front = /^(?:the |a |one |a single )?(?:flat |raw |plain |valid |single )?json(?: object)? (?:with|containing|including)(?: only| just| exactly)? /i;

export function localQuery(request) {
  if (typeof request !== 'string' || request.length > 768) return null;
  if (simple(request)) return request;
  let q = request.replace(/\r?\n$/, '');
  if (/[^\x20-\x7e]/.test(q)) return null;
  q = q.trim().replace(/ +/g, ' ').replace(/[.?]$/, '').replace(/^please /i, '');
  // Recognize a standalone statement of purpose only when it cannot
  // contain conditions or another assignment.
  q = q.replace(/^(?:I'm|I am|we are|we're) (?:filling in|filling out|preparing|putting together|updating) (?:the|our|a|my) (?:project |release |build |deployment )?(?:checklist|report|notes|summary|form)\. /i, '');
  const sources = [...q.matchAll(marker)];
  if (sources.length !== 1) return null;
  const m = sources[0];
  const head = q.slice(0, m.index);
  const tail = q.slice(m.index + m[0].length);
  if (/^(?:read|check|use|using|look in|look at|from|in|open)(?: the file)?$/i.test(head)) {
    if (!/^[,:.]? /.test(tail)) return null;
    q = tail.replace(/^[,:.]? (?:please )?/i, '');
  } else if (/ (?:from|in|of|using)(?: the file)?$/i.test(head)) {
    q = head.replace(/ (?:from|in|of|using)(?: the file)?$/i, '') + tail;
  } else return null;
  // A second sentence may specify the output format, never other work.
  q = q.replace(/(?:[,.] | )(?:with no (?:other|extra) text|no (?:other|extra) text|nothing else|(?:with|using) (?:the |their )?original (?:keys|field names)|(?:keep|preserve) (?:the |their )?original (?:keys|field names))$/i, '');
  let where = '';
  const row = lookup.exec(q);
  if (row) {
    where = row[1];
    q = row[2];
  }
  if (!command.test(q)) return null;
  q = q.replace(command, '');
  let n = null;
  const result = output.exec(q);
  if (result) {
    n = amount(result[1]);
    if (n === -1) return null;
    if (/\bboth (?:fields|values|keys|properties)\b/i.test(result[0])) n = 2;
    q = q.slice(0, result.index);
  } else if (front.test(q)) q = q.replace(front, '');
  else return null;

  const suffix = /^(.*?) (?:for|where) (.+)$/i.exec(q);
  if (suffix) {
    if (where) return null;
    const qualifier = lookup.exec('for ' + suffix[2] + ', end');
    where = qualifier?.[2] === 'end' ? qualifier[1] : suffix[2];
    q = suffix[1];
  }
  q = q.replace(/^(?:the |its )?(?:(?:current )?values of |(?:top-level )?(?:keys|fields|properties)[:,]? )?/i, '')
    .replace(/ (?:fields|keys|properties|values)$/i, '');
  const normalized = 'From ' + m[2] + ', return ' + q + (where ? ' for ' + where : '') + ' as JSON';
  const parsed = simple(normalized);
  return parsed && (n === null || n === parsed.keys.length) ? normalized : null;
}

export const parseFields = request => simple(localQuery(request));
export const copyFields = (request, text) => copy(localQuery(request), text);
