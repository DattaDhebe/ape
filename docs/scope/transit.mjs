import data from './transit-data.mjs';
import { cacheAudit } from './transit-cache.mjs';
import { cacheView } from './cache-view.mjs';

export { data };
export const names = { baseline: 'Original', scoped: 'Rule only', optimized: 'Selection' };
const routes = new Map(data.routes.map(r => [r.id, r]));
const audit = cacheAudit(data.rows, data.routes.filter(r => r.short).map(r => r.id));
const bins = audit.map(row => ({ ...row, originalFresh: row.ruleFresh, originalRead: row.ruleRead,
  optimizedFresh: row.selectedFresh, optimizedRead: row.selectedRead }));
export const { mount, refresh } = cacheView(data, bins, names.scoped, names.optimized);
const number = n => n.toLocaleString('en-US');
export const label = id => routes.get(id).short ? 'One entry' : 'Full guide';
export function guide(row) {
  if (!row.calls.length && row.status !== 'unmetered') return 'No recorded dispatch.';
  if (row.arm === 'baseline') return 'Original guide.';
  if (row.arm === 'scoped') return 'Full guide with coding rule.';
  return label(row.id) + ' with coding rule, ' + number(routes.get(row.id).bytes) + ' bytes.';
}
