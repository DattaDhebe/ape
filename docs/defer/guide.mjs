// Owner-selected Markdown references only. Callers handle file access and
// verify hashes before undo. The browser and CLI use the same text transform.
const limit = 32768;
const maxFiles = 16;
const encoder = new TextEncoder();
const size = text => encoder.encode(text).length;
const filename = number => 'ape-ref-' + number + '.md';
const lookup = number => 'If needed, read ' + filename(number) + ' from the project root.';

function checkText(text) {
  if (typeof text !== 'string' || text.length > limit || size(text) > limit || !text.trim() ||
      /[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029]|\r(?!\n)/u.test(text.replace(/^\uFEFF/, '')) ||
      text.includes('\r\n') && /(^|[^\r])\n/.test(text)) {
    throw new Error('Use a plain UTF-8 guide up to 32 KiB with consistent line endings.');
  }
  if (text.includes('@')) throw new Error('Check for imports before moving sections. Guides containing @ are unsupported.');
  return text.includes('\r\n') ? '\r\n' : '\n';
}

// A ## section includes its nested headings, through the line before the
// next # or ##. Preserve every separator, including any trailing blank lines.
function parse(text, restoring = false) {
  const eol = checkText(text);
  if (!restoring && /ape-ref-|^If needed, read .+ from the project root\.$/im.test(text)) {
    throw new Error('A reference lookup already exists.');
  }
  let offset = text.startsWith('\uFEFF') ? 1 : 0;
  const lines = text.slice(offset).split(eol);
  if (lines.at(-1) === '') lines.pop();
  const sections = [], titles = new Set();
  let section, fence, inList = false;

  function finish(end, to) {
    if (!section) return;
    const { from, heading } = section;
    if (!text.slice(from + heading.length, to).trim()) throw new Error('A section is empty.');
    sections.push({ ...section, end, to, bytes: size(text.slice(from, to)) });
    section = undefined;
  }

  for (const [i, line] of lines.entries()) {
    const from = offset;
    offset += line.length + eol.length;
    if (fence) {
      const close = /^ {0,3}(`+|~+)[ \t]*$/.exec(line);
      if (close && close[1].startsWith(fence)) fence = undefined;
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open) {
      // A de-indented heading can end a list even inside a nested fence.
      if (inList && line.startsWith(' ')) throw new Error('Use unindented fences after list items.');
      if (open[1][0] === '`' && open[2].includes('`')) throw new Error('Invalid code fence.');
      fence = open[1];
      inList = false;
      continue;
    }
    if (/^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/.test(line)) inList = true;
    else if (/^\S/.test(line) && !lines[i - 1]?.trim()) inList = false;
    // Hidden headings, setext headings, nested fences and link definitions
    // may change scope or interpretation when moved to a separate document.
    if (/`{3}|~{3}|<[/!?a-z]|-->|\[[^\[\]]+\]:/i.test(line) ||
        /^[ \t]*(?:=+|-+|\+{3})[ \t]*$/.test(line) ||
        /^[ \t]+#/.test(line)) throw new Error('Use simple Markdown with unindented headings.');
    if (!line.startsWith('#')) continue;
    inList = false;
    const match = /^(#{1,6})[ \t]+(.+)$/.exec(line);
    if (!match || !match[2].trim()) throw new Error('Check the Markdown heading syntax.');
    if (match[1].length > 2) continue;
    finish(i, from);
    if (match[1] === '#') continue;
    const title = match[2].trim().replace(/[ \t]#+$/, '').trim();
    const key = title.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ');
    if (!title || /^#+$/.test(title) || titles.has(key)) throw new Error('Use distinct, nonempty section headings.');
    titles.add(key);
    section = { number: sections.length + 1, title, start: i + 1, from, heading: line };
  }
  if (fence) throw new Error('Close all code fences before moving sections.');
  finish(lines.length, text.length);
  return { sections, eol };
}

export function inventory(text) {
  return parse(text).sections.map(({ number, title, start, end, bytes }) => ({ number, title, start, end, bytes }));
}

function selection(numbers, count) {
  if (!Array.isArray(numbers) || Object.getPrototypeOf(numbers) !== Array.prototype ||
      !numbers.length || numbers.length > maxFiles || Reflect.ownKeys(numbers).length !== numbers.length + 1) {
    throw new Error('Select between 1 and ' + maxFiles + ' sections.');
  }
  const selected = new Set();
  for (let i = 0; i < numbers.length; i++) {
    const n = Object.getOwnPropertyDescriptor(numbers, i)?.value;
    if (!Number.isInteger(n) || n < 1 || n > count || selected.has(n)) {
      throw new Error('Use distinct section numbers from the inventory.');
    }
    selected.add(n);
  }
  return selected;
}

export function deferGuide(text, numbers) {
  const { sections, eol } = parse(text);
  const selected = selection(numbers, sections.length);
  const files = {};
  let root = '', previous = 0;
  for (const { number, from, to, heading } of sections) {
    if (!selected.has(number)) continue;
    const original = text.slice(from, to);
    files[filename(number)] = original;
    root += text.slice(previous, from) + heading + eol + lookup(number) + (original.endsWith(eol) ? eol : '');
    previous = to;
  }
  root += text.slice(previous);
  checkText(root);
  return { root, files };
}

export function restoreGuide(root, files) {
  const { sections } = parse(root, true);
  if (!files || typeof files !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(files))) {
    throw new Error('Expected a plain reference file map.');
  }
  const keys = Reflect.ownKeys(files);
  if (!keys.length || keys.length > maxFiles) throw new Error('Invalid number of reference files.');
  const numbers = [], originals = {};
  let text = '', previous = 0, total = 0;
  for (const { number, from, to } of sections) {
    const name = filename(number);
    const entry = Object.getOwnPropertyDescriptor(files, name);
    if (!entry) continue;
    if (!entry.enumerable || typeof entry.value !== 'string' || (total += entry.value.length) > limit) {
      throw new Error('Invalid reference file.');
    }
    originals[name] = entry.value;
    numbers.push(number);
    text += root.slice(previous, from) + entry.value;
    previous = to;
  }
  if (numbers.length !== keys.length) throw new Error('Unexpected reference file names.');
  text += root.slice(previous);
  // Rebuild from scratch. This rejects misplaced lookups, heading changes,
  // extra sections, redirections and files that absorb neighboring lines.
  const plan = deferGuide(text, numbers);
  if (plan.root !== root || keys.some(name => plan.files[name] !== originals[name])) {
    throw new Error('Reference files and guide lookups do not match.');
  }
  return text;
}
