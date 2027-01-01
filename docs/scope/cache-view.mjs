const clients = { codex: 'Codex', claude: 'Claude Code' };
const types = { code: 'Repair', extraction: 'Lookup', classification: 'Label', writing: 'Write' };
const groups = { short: 'Shortened', after: 'Full after short', stable: 'Full after full', cold: 'Cold start' };
const el = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const create = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

// Each audit supplies aligned, first-call token totals for one study only.
export function cacheView(data, audit, before, after) {
  const routes = new Map(data.routes.map(r => [r.id, r]));
  let active = 'after';

  function sequence(agent, round) {
    const block = data.rows.filter(r => r.agent === agent && r.round === round && r.arm === 'optimized');
    const line = create('ol', '');
    line.setAttribute('aria-label', 'Round ' + round + ' scheduled sequence');
    for (const [i, r] of block.entries()) {
      const group = routes.get(r.id).short ? 'short' : !i ? 'cold' :
        routes.get(block[i - 1].id).short ? 'after' : 'stable';
      const item = create('li', '');
      const text = types[r.workload] + ' ' + r.language.toUpperCase() +
        (r.workload === 'extraction' && data.order ? r.id.slice(r.id.lastIndexOf('-') + 1) : '');
      item.append(create('b', text), create('span', group === 'short' ? 'Short' : group === 'cold' ? 'Cold' : 'Full'));
      item.dataset.group = group;
      item.classList.toggle('selected', active === group);
      item.setAttribute('aria-label', (i + 1) + '. ' + text + ', ' + groups[group]);
      line.append(item);
    }
    el('sequence').append(create('p', 'Round ' + round), line);
  }

  function bar(name, fresh, read, max) {
    const row = create('div', '');
    const header = create('p', '');
    header.append(create('strong', name), create('span', number(fresh) + ' fresh · ' + number(read) + ' cached'));
    const track = create('div', '');
    track.className = 'token-track';
    track.setAttribute('aria-hidden', 'true');
    for (const value of [fresh, read]) {
      const segment = create('span', '');
      segment.style.width = (value * 100 / max) + '%';
      track.append(segment);
    }
    row.append(header, track);
    el('cache-bars').append(row);
  }

  function refresh() {
    const agent = el('agent').value;
    const round = Number(el('round').value);
    for (const b of el('group').children) b.setAttribute('aria-pressed', b.dataset.group === active);
    el('cache-state').textContent = clients[agent] + ' · All workloads';
    el('sequence').replaceChildren();
    for (const n of round ? [round] : [1, 2]) sequence(agent, n);
    const r = audit.find(row => row.agent === agent && row.round === round && row.group === active);
    el('cache-heading').textContent = groups[active] + ' · ' + r.attempts + (r.attempts === 1 ? ' matched pair' : ' matched pairs') +
      (r.excluded ? ' · ' + r.excluded + ' excluded' : '');
    el('cache-bars').replaceChildren();
    if (!r.attempts) {
      el('cache-note').textContent = 'No comparable first calls in this group.';
      return;
    }
    const delta = r.optimizedFresh - r.originalFresh;
    el('cache-note').textContent = !delta ? 'The setups used the same number of fresh input tokens.' :
      after + ' used ' + number(Math.abs(delta)) + (delta > 0 ? ' more' : ' fewer') + ' fresh input tokens in total.';
    const max = Math.max(1, r.originalFresh + r.originalRead, r.optimizedFresh + r.optimizedRead);
    bar(before, r.originalFresh, r.originalRead, max);
    bar(after, r.optimizedFresh, r.optimizedRead, max);
  }

  function mount(pause) {
    for (const b of el('group').children) b.onclick = () => {
      pause();
      active = b.dataset.group;
      refresh();
    };
    refresh();
  }
  return { mount, refresh };
}
