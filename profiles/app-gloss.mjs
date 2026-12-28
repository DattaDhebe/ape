import { constrain } from './constrained.mjs';

// A trusted local host registers a workflow once. Preserve the user's exact
// input, including its language. Never choose a workflow from the payload.
const guides = {
  support: {
    contract: { labels: ['access', 'billing', 'display'] },
    text: 'Support reports in Kiswahili. Sign-in or permissions (kuingia, ruhusa) = access. Invoices or payments (ankara, malipo) = billing. Text or colors shown incorrectly (maandishi, rangi) = display. Output just one label: access, billing or display.',
  },
  pickup: {
    contract: { prefix: 'PK-', digits: 4, absent: 'NONE' },
    text: 'Pickup notes in Kiswahili. Copy only the confirmed (iliyothibitishwa) pickup code PK- plus four digits. Ignore canceled (iliyofutwa) and tentative (ya muda) pickups. If none is confirmed, output NONE.',
  },
};

export function withGloss(body, workflow, locale, contract) {
  if (locale !== 'sw' || typeof workflow !== 'string' || !Object.hasOwn(guides, workflow) ||
      !body || typeof body.instructions !== 'string' || !body.instructions.trim() ||
      body.model !== 'qwen3:4b-instruct' || body.stream !== false || body.temperature !== 0 ||
      body.max_output_tokens !== 128 || !constrain(body, contract, 'literal')) return body;
  const guide = guides[workflow];
  if (JSON.stringify(contract) !== JSON.stringify(guide.contract) ||
      body.instructions.includes(guide.text)) return body;
  return { ...body, instructions: body.instructions + '\n\n' + guide.text };
}
