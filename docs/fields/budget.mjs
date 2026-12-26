// Each row describes an original workload and the subset an intervention
// can affect. Money must be in a common integer unit and include any fees.
// These are best cases with unchanged fallback charges and no lost passes.
const natural = n => Number.isSafeInteger(n) && n >= 0;
const percent = n => natural(n) && n <= 100;

export function required(input, cut, target) {
  const { tasks, passes, spend, selected, solved, affected } = input ?? {};
  if (![tasks, passes, spend, selected, solved, affected].every(natural) ||
      !percent(cut) || !percent(target) || target === 100 || !tasks ||
      selected > tasks || passes > tasks || solved > passes || solved > selected ||
      affected > spend || passes - solved > tasks - selected ||
      (!selected && affected) || (tasks === selected && spend !== affected)) return null;
  if (!spend || !passes) return null;

  // after / (passes + extra) <= before / passes * (1 - target / 100)
  // Keep integer precision at the boundary, including exact ties.
  const before = BigInt(spend), delta = BigInt(affected);
  const after = 100n * before - delta * BigInt(cut);
  const limit = before * BigInt(100 - target);
  const extra = (after * BigInt(passes) + limit - 1n) / limit - BigInt(passes);
  const available = selected - solved;
  const needed = extra < 0n ? 0 : Number(extra);
  if (!natural(needed)) return null;
  return {
    share: affected / spend, available, needed, possible: needed <= available,
    ceiling: 1 - (spend - affected) / spend * passes / (passes + available),
  };
}

// Both published studies use the same USD rates. One unit is $0.05 per
// million tokens. An unmetered APE arm never supplies baseline numbers.
function units(arm, price) {
  if (!arm || arm.unknown !== 0 || ![arm.input, arm.cacheRead, arm.cacheWrite, arm.output].every(natural)) return null;
  const amount = 20 * arm.input + (price === 'full' ? 20 : 2) * arm.cacheRead +
    (price === 'full' ? 20 : 25) * arm.cacheWrite + 80 * arm.output;
  if (!natural(amount) || !Number.isFinite(arm[price]) ||
      Math.abs(amount / 20e6 - arm[price]) > 1e-10) return null;
  return amount;
}

export const groups = { code: 'Code repairs', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };

export function forecast(results, agent, group, price, cut, target) {
  if (!Array.isArray(results) || !Object.hasOwn(groups, group) ||
      !['codex', 'claude'].includes(agent) || !['cost', 'full'].includes(price)) return null;
  const amounts = [];
  for (const repeat of [1, 2, 0]) {
    const pick = key => {
      const rows = results.filter(t => t?.agent === agent && t.repeat === repeat && t.group === key);
      return rows.length === 1 ? rows[0].baseline : null;
    };
    const all = pick('all'), part = pick(group);
    const input = { tasks: all?.attempts, passes: all?.passes, spend: units(all, price),
      selected: part?.attempts, solved: part?.passes, affected: units(part, price) };
    const result = required(input, cut, target);
    if (!result) return null;
    amounts.push({ input, result });
  }
  const [one, two, both] = amounts;
  if (one.input.tasks !== two.input.tasks || one.input.selected !== two.input.selected ||
      Object.keys(both.input).some(k => both.input[k] !== one.input[k] + two.input[k])) return null;
  return { rounds: [one.result, two.result], overall: both.result,
    possible: amounts.every(a => a.result.possible),
    minimum: Math.max(both.result.needed, one.result.needed + two.result.needed) };
}

// A candidate must pass at both prices on the same set of successful tasks.
// The tighter bound may come from different prices in different rounds.
export function plan(results, agent, group, cut, target) {
  const prices = ['cost', 'full'].map(price => forecast(results, agent, group, price, cut, target));
  if (prices.some(p => !p)) return null;
  const [discounted, full] = prices;
  const requiredIn = discounted.rounds.map((r, i) => Math.max(r.needed, full.rounds[i].needed));
  const minimum = Math.max(...prices.map(p => p.minimum), requiredIn[0] + requiredIn[1]);
  return {
    minimum, requiredIn, possible: prices.every(p => p.possible),
    available: discounted.overall.available, share: discounted.overall.share,
    best: Math.min(...prices.flatMap(p => [p.overall, ...p.rounds].map(r => r.ceiling))),
  };
}

export function setupBudget(document, results) {
  const get = id => document.getElementById(id);
  const percent = value => (100 * value).toFixed(1) + '%';
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function update() {
    const group = get('focus').value;
    const cut = Number(get('cut').value), target = Number(get('goal').value);
    const cards = [];
    for (const [agent, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      const card = element('div');
      cards.push(card);
      card.append(element('h3', name));
      const row = plan(results, agent, group, cut, target);
      if (!row) {
        card.append(element('p', 'Complete baseline results are required.'));
        continue;
      }
      const { available, best, minimum, possible, requiredIn: [one, two], share } = row;
      const summary = !possible ? 'Out of reach at this spending cut' :
        minimum === 0 ? 'No extra passes needed' :
          minimum + ' more first ' + (minimum === 1 ? 'pass' : 'passes') + ' needed';
      const title = element('strong', summary);
      if (!possible) title.className = 'warning';
      const split = 'Round 1 needs at least ' + one + ' and round 2 needs at least ' + two + '.';
      card.append(title,
        element('p', groups[group] + ' accounted for ' + percent(share) + ' of original spend with discounted reads.'),
        element('p', 'There were ' + available + ' failures to improve. ' + split),
        element('p', 'Best case across both rounds and prices · ' + percent(best) + ' lower cost per success.'));
    }
    get('forecast').replaceChildren(...cards);
  }
  for (const id of ['focus', 'cut', 'goal']) get(id).addEventListener('change', update);
  update();
}
