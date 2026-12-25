// This transform has no file or network access. Only an owner-marked,
// self-contained reference can leave the root. Never guess a folder.
const size = text => new TextEncoder().encode(text).length;
const indexPrefix = 'Optional reference in ';
const indexSuffix = ' from the Git root.';
const end = '## End optional reference';

function lines(text) {
  if (typeof text !== 'string' || text.length > 32768 || size(text) > 32768 ||
      /[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029]|\r(?!\n)/u.test(text.replace(/^\uFEFF/, '')) ||
      text.includes('\r\n') && /(^|[^\r])\n/.test(text)) throw new Error('Use a plain UTF-8 guide up to 32 KiB with consistent line endings.');
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function folder(path) {
  if (typeof path !== 'string' || path.length > 160 || path.split('/').length > 8 ||
      path.split('/').some(part => !/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(part) ||
        /^(?:con|prn|aux|nul|com\d|lpt\d|node_modules|vendor)$/i.test(part))) {
    throw new Error('Use plain relative folders without links, dot segments or reserved names.');
  }
  return path;
}

function validate(file, rule) {
  if (!['AGENTS.md', 'CLAUDE.md'].includes(file) || typeof rule !== 'string' ||
      !rule.trim() || /[\r\n]/.test(rule)) throw new Error('Unsupported project rule.');
}

export function folderGuide(source, file, rule) {
  validate(file, rule);
  const eol = lines(source);
  if (/<!--|-->|~~~|\x60{3}|@|<\/?[a-z!]|^\s*(?:---|\+\+\+)\s*$/im.test(source) ||
      source.includes(indexPrefix) || source.includes(rule)) {
    throw new Error('Keep existing imports, complex Markdown and installed rules unchanged. Use a simple guide before APE setup.');
  }
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const input = source.slice(bom.length).split(eol);
  const top = [], sections = [];
  let start, path;
  for (const [i, line] of input.entries()) {
    const open = /^## Optional reference \(\.\/([^)]+)\)$/.exec(line);
    if (open && start === undefined) {
      path = folder(open[1]);
      const normalized = path.toLowerCase() + '/';
      if (sections.length >= 16 || sections.some(s => {
        const seen = s.path.toLowerCase() + '/';
        return seen.startsWith(normalized) || normalized.startsWith(seen);
      })) throw new Error('Choose at most 16 distinct, non-overlapping folders per guide.');
      start = i;
    } else if (line === end && start !== undefined) {
      if (!input.slice(start + 1, i).join('').trim()) throw new Error('An optional reference is empty.');
      const text = input.slice(start, i + 1).join(eol) + eol;
      sections.push({ path, text });
      top.push(indexPrefix + path + '/' + file + indexSuffix);
      start = undefined;
    } else if (/#.*optional\s+reference/i.test(line) ||
      start !== undefined && /^(?:\s*#{1,2}(?:\s|$)|\s*(?:=+|-+)\s*$)/.test(line)) {
      throw new Error('Check the optional reference headings and closing markers.');
    } else if (start === undefined) top.push(line);
  }
  if (start !== undefined || !sections.length) throw new Error('Expected complete owner-marked optional references.');
  const root = bom + top.join(eol) + eol + eol + rule + eol;
  const bytes = size(root);
  if (sections.some(s => bytes + size(s.text) > 32768)) throw new Error('Root plus local reference would exceed 32 KiB.');
  return { root, sections, bytes, originalBytes: size(source) };
}

// Reconstruct the exact source from installed guides, including a missing
// terminal newline. Do not accept a path from a receipt.
export function rebuildGuide(root, file, rule, read) {
  validate(file, rule);
  const eol = lines(root);
  const suffix = eol + eol + rule + eol;
  if (!root.endsWith(suffix)) throw new Error('The installed rule changed.');
  const bom = root.startsWith('\uFEFF') ? '\uFEFF' : '';
  const ending = '/' + file + indexSuffix;
  const seen = new Set();
  let total = 0;
  const source = root.slice(bom.length, -suffix.length).split(eol).map(line => {
    if (!line.startsWith(indexPrefix)) return line;
    if (!line.endsWith(ending)) throw new Error('The guide index changed.');
    const path = folder(line.slice(indexPrefix.length, -ending.length));
    if (seen.size >= 16 || seen.has(path.toLowerCase())) throw new Error('Invalid guide index.');
    seen.add(path.toLowerCase());
    const text = read(path);
    if (!text || !text.endsWith(eol) || lines(text) !== eol) throw new Error('A local reference changed.');
    total += size(text);
    if (total > 32768 + eol.length || !text.startsWith('## Optional reference (./' + path + ')' + eol) ||
        !text.endsWith(eol + end + eol)) throw new Error('A local reference no longer matches its index.');
    return text.slice(0, -eol.length);
  }).join(eol);
  return bom + source;
}
