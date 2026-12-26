import { receipts as checks } from '../readback/receipt.mjs';
import { receipts as listings } from '../listing/receipt.mjs';

// The initial test may have travelled in a listing instead of a read.
// Require the actual list call ID and exact response, including file and
// public result. Do not infer receipt from another action or a later save.
export function receipts(agent) {
  const tests = checks(agent);
  const lists = listings(agent);
  return {
    observe(body, turn) {
      tests.observe(body, turn);
      lists.observe(body, turn);
    },
    mark(actions) {
      const checksOnly = tests.mark(actions);
      const attached = actions.filter(a => a.via === 'list');
      if (!attached.length) return checksOnly;
      if (attached.length !== 1 || attached[0].tool !== 'check' || !attached[0].digest ||
          actions[1] !== attached[0] || actions[0].tool !== 'list_files' || !actions[0].ok) {
        throw new Error('Unexpected listing check.');
      }
      const [{ received, receivedAt }] = lists.mark([{
        tool: 'list_files', preview: true, digest: attached[0].digest,
      }]);
      return checksOnly.map(a => a.via === 'list' ? { ...a, received, receivedAt } : a);
    },
  };
}
