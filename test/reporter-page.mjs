import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');

// Exercise the production script against the real page IDs and table columns.
export function studyPage(study, reports) {
  const elements = {};
  for (const [, tag, id, attrs] of html.matchAll(/<(\w+)[^>]* id="task-([^"]+)"([^>]*)>/g)) {
    const content = html.split('id="task-' + id + '"')[1].split('</' + tag + '>')[0];
    const el = elements[id] = {
      hidden: attrs.includes('hidden'),
      addEventListener(event, action) { this[event] = action; },
    };
    if (tag === 'input') el.value = attrs.match(/value="([^"]+)"/)[1];
    if (tag === 'select') el.value = content.match(/<option value="([^"]+)"/)[1];
    if (tag !== 'table') continue;
    const cells = Array.from(content.matchAll(/<th scope="col">([^<]+)</g), m => ({ textContent: m[1] }));
    el.tHead = { rows: [{ cells }] };
    const rows = [];
    el.tBodies = [{
      replaceChildren() { rows.length = 0; },
      insertRow() {
        const row = [];
        rows.push(row);
        return {
          setAttribute(name, value) { row[name] = value; },
          append(cell) { row.push(cell); },
          insertCell() { const cell = {}; row.push(cell); return cell; },
        };
      },
    }];
    el.active = () => rows.filter(r => r['aria-current']).map(r => r[0].textContent);
    el.values = () => Object.fromEntries(rows.map(([key, ...values]) =>
      [key.textContent, values.map(c => c.textContent)]));
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(script, { document, ...reports,
    URLSearchParams, location: { search: '?study=' + study } });
  return elements;
}
