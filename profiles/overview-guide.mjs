// Only explicitly selected package sections may change. The first paragraph
// remains at the root. The folder guide parser checks paths and size limits.
import { folderGuide, rebuildGuide } from './folder-guide.mjs';

const close = '## End optional reference';
const opening = /^## Optional reference \(\.\/([^)]+)\)$/;
const lineEnd = s => s.includes('\r\n') ? '\r\n' : '\n';
function checkFolders(folders) {
  if (!Array.isArray(folders) || !folders.length || folders.length > 16 ||
      folders.some(name => typeof name !== 'string' || name.length > 160 ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9_-]*)*$/.test(name)) ||
      new Set(folders.map(s => s.toLowerCase())).size !== folders.length) {
    throw Error('Choose distinct relative folder paths separated by commas.');
  }
}

export function markSections(source, folders, keepOverview = true) {
  checkFolders(folders);
  if (typeof source !== 'string' || source.length > 32768 || /#.*optional\s+reference/i.test(source) ||
      /^(?:[ \t]+#|[ \t]*(?:-+|=+)[ \t]*$)/m.test(source)) {
    throw Error('Use plain headings and paragraphs without existing reference markers.');
  }
  const eol = lineEnd(source);
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const lines = source.slice(bom.length).split(eol);
  const seen = new Set();
  const output = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i++];
    output.push(line);
    const path = /^## (.+)$/.exec(line)?.[1];
    if (!folders.includes(path)) continue;
    if (seen.has(path)) throw Error('A selected heading is repeated.');
    seen.add(path);
    const start = i;
    while (i < lines.length && !/^#{1,2}(?:\s|$)/.test(lines[i])) i++;
    let end = i;
    while (end > start && lines[end - 1] === '') end--;
    const body = lines.slice(start, end);
    if (body.some(s => s && (!/^\p{L}/u.test(s) || / {2}$/.test(s)))) {
      throw Error('Keep selected references to simple prose paragraphs.');
    }
    let first = 0;
    while (first < body.length && body[first] === '') first++;
    const split = body.indexOf('', first);
    if (split <= first) throw Error('Give each selected heading an overview and separate optional details.');
    let detail = split;
    while (body[detail] === '') detail++;
    const cut = keepOverview ? detail : first;
    output.push(...body.slice(0, cut), '## Optional reference (./' + path + ')',
      ...body.slice(cut), close, ...lines.slice(end, i));
  }
  if (seen.size !== folders.length) throw Error('Each selected folder needs its own exact level-two heading.');
  return bom + output.join(eol);
}

function unmark(source) {
  const eol = lineEnd(source);
  return source.split(eol).filter(s => s !== close && !opening.test(s)).join(eol);
}

export function overviewGuide(source, file, rule, folders) {
  const marked = markSections(source, folders);
  if (unmark(marked) !== source) throw Error('Unable to preserve the original guide.');
  const plan = folderGuide(marked, file, rule);
  return { ...plan, originalBytes: new TextEncoder().encode(source).length };
}

export function restoreOverview(root, file, rule, read) {
  return unmark(rebuildGuide(root, file, rule, read));
}
