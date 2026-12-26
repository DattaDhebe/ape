import { parseFields, copyFields } from './lookup.mjs';

const routes = [
  { code: 'R3', zone: 'west', name: 'Orchard', km: 12, closed: true },
  { code: 'R8', zone: 'west', name: 'Quarry', km: 7, closed: false },
];
const examples = {
  manifest: {
    path: 'package.json',
    request: 'From package.json, give me name, version and license as JSON.',
    data: { name: 'trail-atlas', version: '1.3.0', private: true, license: 'MIT' },
  },
  route: {
    path: 'routes.json',
    request: 'From routes.json, return name, km and closed for code R8 as JSON.',
    data: routes,
  },
  ambiguous: {
    path: 'routes.json',
    request: 'From routes.json, return name and km for zone west as JSON.',
    data: routes,
  },
  total: {
    path: 'routes.json',
    request: 'From routes.json, calculate the total distance as JSON.',
    data: routes,
  },
};

export function setupDemo(document) {
  const get = id => document.getElementById(id);
  const source = get('source'), request = get('request'), example = get('example');

  function preview() {
    const path = examples[example.value].path;
    const query = parseFields(request.value);
    const answer = query?.path === path ? copyFields(request.value, source.value) : null;
    const local = answer !== null;
    const empty = !request.value.trim();
    const decision = get('decision');
    decision.dataset.local = String(local);
    decision.textContent = empty ? 'Waiting for a request' : local ? 'Local answer · no model call' : 'Needs an agent';
    let reason;
    if (empty) reason = 'Ask for specific keys from ' + path + ' as JSON.';
    else if (!query) reason = 'APE can only copy named fields. Calculations, edits and unclear requests go to the agent unchanged.';
    else if (query.path !== path) reason = 'Only ' + path + ' is approved for this example.';
    else if (!local) reason = 'Check the JSON, key spelling and value types.' +
      (query.where ? ' Exactly one row must match.' : ' For an array, name the row you need.');
    else reason = 'Copied ' + query.keys.join(', ') + ' from ' + (query.where ? 'one matching row in ' : '') + path + '.';
    get('reason').textContent = reason;
    get('output-label').textContent = empty ? 'No request' : local ? 'JSON reply' : 'Original request for fallback';
    get('output').textContent = local ? answer : request.value;
  }

  function loadExample() {
    const { path, request: message, data } = examples[example.value];
    get('filename').textContent = path;
    request.value = message;
    source.value = JSON.stringify(data, null, 2);
    preview();
  }
  example.addEventListener('change', loadExample);
  get('reset').addEventListener('click', loadExample);
  for (const input of [source, request]) input.addEventListener('input', preview);
  loadExample();
  get('demo').hidden = false;
  get('fallback').hidden = true;
}

function prices(arm, pricing) {
  const amount = arm[pricing];
  const spend = arm.unknown || !Number.isFinite(amount) || amount < 0 ? null : amount;
  return { spend, each: spend === null || !arm.passes ? null : spend / arm.passes };
}

function difference(a, b) {
  if (a.spend === null || b.spend === null) return 'Savings unknown · missing usage';
  if (a.each === null || b.each === null) return 'Savings undefined · zero passes';
  if (!a.each) return 'Savings undefined · zero original cost';
  const delta = 100 * (1 - b.each / a.each);
  if (Math.abs(delta) < 1e-10) return 'No change in cost per success';
  const percent = Math.abs(delta) < 0.01 ? 'Under 0.01' : Math.abs(delta).toFixed(2);
  return percent + (delta > 0 ? '% lower' : '% higher') + ' cost per success';
}

const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(6);
const passes = arm => arm.passes + ' of ' + arm.attempts;

export function setupStudy(document, results) {
  const get = id => document.getElementById(id);
  function element(tag, value) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function comparison(result, name, pricing) {
    const { baseline: a, optimized: b, lost, gained, group } = result;
    const before = prices(a, pricing), after = prices(b, pricing);
    const card = element('div'), table = element('table'), header = element('tr');
    for (const title of ['Measure', 'Agent', 'APE']) {
      const th = element('th', title);
      th.scope = 'col';
      header.append(th);
    }
    table.append(element('caption', name), header);
    function row(title, left, right) {
      const tr = element('tr'), th = element('th', title);
      th.scope = 'row';
      tr.append(th, element('td', left), element('td', right));
      table.append(tr);
    }
    row('First passes', passes(a), passes(b));
    if (group === 'code') row('Working fixes', a.working, b.working);
    row('Local answers', a.local, b.local);
    row('Metered calls', a.calls, b.calls);
    if (a.unknown || b.unknown) row('Missing usage', a.unknown, b.unknown);
    const total = arm => (arm.input + arm.cacheRead + arm.cacheWrite + arm.output).toLocaleString('en-US');
    row('Metered tokens', total(a), total(b));
    row('Cache reads', a.cacheRead.toLocaleString('en-US'), b.cacheRead.toLocaleString('en-US'));
    row('Output tokens', a.output.toLocaleString('en-US'), b.output.toLocaleString('en-US'));
    row('Estimated spend', usd(before.spend), usd(after.spend));
    row('Cost per success', a.passes ? usd(before.each) : 'No passes', b.passes ? usd(after.each) : 'No passes');
    const pairs = element('p', 'First passes · ' + lost + ' lost · ' + gained + ' gained');
    if (lost) pairs.className = 'warning';
    card.append(table, element('strong', (b.local ? '' : 'Variation · ') + difference(before, after)), pairs);
    return card;
  }

  function update() {
    const group = get('group').value;
    const repeat = Number(get('repeat').value);
    const pricing = get('pricing').value === 'full' ? 'full' : 'cost';
    get('scope').textContent = group === 'all'
      ? 'All workloads are included. Select Extraction to isolate the tasks eligible for local replies.'
      : group === 'extraction'
        ? 'Extraction includes requests sent to the agent when APE could not answer locally.'
        : 'These controls used the agent in both setups. Differences show variation between runs.';
    const panels = [];
    for (const [agent, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      const result = results.find(r => r.agent === agent && r.group === group && r.repeat === repeat);
      panels.push(result ? comparison(result, name, pricing) : element('p', 'Missing results for ' + name + '.'));
    }
    get('comparison').replaceChildren(...panels);
  }

  for (const id of ['group', 'pricing', 'repeat']) get(id).addEventListener('change', update);
  update();
  get('study-view').hidden = false;
  get('study-fallback').hidden = true;
}

if (typeof document !== 'undefined') {
  setupDemo(document);
  const { results } = await import('./results.mjs');
  setupStudy(document, results);
}
