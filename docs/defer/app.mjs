import { inventory, deferGuide } from './guide.mjs';

const sample = `# Field notes
Keep date filters in UTC. Run npm test before submitting changes.

## Example field survey
The demonstration survey follows a two-person team along the eastern shoreline. Priya started at the jetty with a reading of 14 degrees and recorded four sightings before the team moved upriver. Sam entered the same survey on a tablet while offline. Once both devices had a signal, the history view showed two drafts with the same location and different observation times.

In the sample export, each sighting has its own line. The first entry refers to a heron on the north bank. The second and third refer to sandpipers near a gravel bar. A photo attached to the fourth entry shows the old ferry crossing. The draft saved on the tablet has no photo.

## Example import from an older release
A volunteer imported a week of readings from a shared spreadsheet. The sheet included two rows for each morning because two observers had measured the water independently. The preview grouped all fourteen rows by date and showed the station name in the left column. A blank cell for wind direction appeared as a dash.

The second sheet used station numbers instead of names. The volunteer matched station 07 to the jetty and station 12 to the upper bend. After importing, the team reviewed the timeline and found the first morning listed twice. One observer had entered the date in local time. The original spreadsheet remained available in the practice workspace.`;
const rule = 'Turn plain requests into working changes. Silently identify the goal, constraints and a way to verify it. Keep project rules. Ask only about blocking gaps. Reuse context. Search by symbol or error and read relevant ranges. Skip unrelated files and repeated output. Make the smallest complete change. Run focused checks, widening for shared behavior. Diagnose failures before retrying. Briefly report changes, verification and gaps.';
const encoder = new TextEncoder();
const size = text => encoder.encode(text).length;
const bytes = value => value.toLocaleString('en-US') + (value === 1 ? ' byte' : ' bytes');
const names = { codex: 'AGENTS.md', claude: 'CLAUDE.md', gemini: 'GEMINI.md', both: 'AGENTS.md and CLAUDE.md' };

export function setupPreview(document) {
  const get = id => document.getElementById(id);
  const source = get('source');
  const agent = get('agent');
  const choices = get('choices');
  const files = get('files');
  const status = get('status');
  const command = get('command');
  const copied = get('copied');
  let boxes = [], problem = '', revision = 0;

  function file(name, text) {
    const entry = document.createElement('details');
    const summary = document.createElement('summary');
    const content = document.createElement('pre');
    summary.textContent = name + ' · ' + bytes(size(text));
    content.textContent = text;
    content.tabIndex = 0;
    entry.append(summary, content);
    files.append(entry);
  }

  function render() {
    revision++;
    const client = Object.hasOwn(names, agent.value) ? agent.value : 'codex';
    const numbers = boxes.filter(box => box.checked).map(box => Number(box.value));
    get('both').hidden = client !== 'both';
    get('bars').hidden = true;
    get('approval').hidden = true;
    get('advice').textContent = 'List section numbers in your own project. This command leaves your files untouched.';
    command.textContent = 'npx --ignore-scripts github:DattaDhebe/ape defer --agent ' + client;
    copied.textContent = '';
    files.replaceChildren();
    status.dataset.smaller = 'false';
    status.textContent = problem || 'Select an optional section to compare sizes.';
    if (problem || !numbers.length) return;

    let plan;
    try { plan = deferGuide(source.value, numbers); }
    catch (error) { status.textContent = error.message; return; }

    const root = plan.root + (plan.root.endsWith('\n') ? '\n' : '\n\n') + rule + '\n';
    const before = size(source.value);
    const after = size(root);
    const total = after + Object.values(plan.files).reduce((sum, text) => sum + size(text), 0);
    for (const [id, bar, count] of [['before', 'original', before], ['after', 'scoped', after], ['total', 'all', total]]) {
      get(id).textContent = bytes(count);
      get(bar).max = total;
      get(bar).value = count;
    }
    get('bars').hidden = false;
    get('overhead').textContent = bytes(total - before) + ' extra if the agent reads every reference.';
    file(names[client], root);
    for (const [name, text] of Object.entries(plan.files)) file(name, text);
    if (after >= before) {
      status.textContent = 'Keep the original. The new guide would be as large or larger.';
      return;
    }
    status.dataset.smaller = 'true';
    status.textContent = 'The startup guide shrinks by ' + bytes(before - after) + '.';
    get('approval').hidden = false;
    command.textContent += ' --sections ' + numbers.join(',');
    get('advice').textContent = 'Check that the section numbers match your project. This command only previews the changes.';
  }

  function refresh(example = false) {
    choices.replaceChildren();
    boxes = [];
    problem = '';
    const text = source.value;
    if (!text) problem = 'Paste a guide or load the sample.';
    else if (text.length > 32768) problem = 'Use a guide up to 32 KiB.';
    else if (text.replace(/\s+/g, ' ').includes(rule)) problem = 'Paste the original guide before adding APE’s coding rule.';
    else try {
      for (const { number, title, start, end, bytes: count } of inventory(text)) {
        const label = document.createElement('label');
        const box = document.createElement('input');
        const description = document.createElement('span');
        const info = document.createElement('small');
        box.type = 'checkbox';
        box.value = String(number);
        box.checked = example;
        description.textContent = number + '. ' + title;
        info.textContent = 'Lines ' + start + '–' + end + ' · ' + bytes(count);
        description.append(info);
        label.append(box, description);
        choices.append(label);
        boxes.push(box);
      }
      if (!boxes.length) problem = 'Add a ## heading above a self-contained example.';
    } catch (error) { problem = error.message; }
    render();
  }

  function loadSample() {
    source.value = sample;
    refresh(true);
  }
  get('sample').addEventListener('click', loadSample);
  get('clear').addEventListener('click', () => { source.value = ''; refresh(); source.focus(); });
  source.addEventListener('input', () => refresh());
  choices.addEventListener('change', render);
  agent.addEventListener('change', render);
  get('copy').addEventListener('click', async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(command.textContent);
      if (current === revision) copied.textContent = 'Preview command copied.';
    } catch {
      if (current === revision) copied.textContent = 'Select the command and copy it manually.';
    }
  });
  loadSample();
  get('demo').hidden = false;
  get('fallback').hidden = true;
}

if (typeof document !== 'undefined') setupPreview(document);
