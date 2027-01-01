// Fixed, public questions. A test checks these against the frozen selector.
export default [
  {
    label: 'English', language: 'en', id: 'en-1',
    question: 'Which aisle is TS-3416 in? Give me just the code as it appears in stock.json.',
    addition: 'Public record data (literal): stock.json {"sku":"TS-3416","aisle":"H-20"}',
  },
  {
    label: 'Español', language: 'es', id: 'es-2',
    question: 'Estoy revisando el inventario de TS-1856. Dime solo el número que aparece en units en stock.json.',
    addition: null,
  },
  {
    label: 'Français', language: 'fr', id: 'fr-1',
    question: 'Combien d’unités reste-t-il pour la référence TS-3825 ? Réponds uniquement avec le nombre indiqué dans le champ units de stock.json.',
    addition: 'Public record data (literal): stock.json {"sku":"TS-3825","units":29}',
  },
  {
    label: 'Two fields', language: 'en', id: null,
    question: 'Return the aisle and bin for TS-1234 in stock.json as a two-column CSV with a header.',
    addition: null,
  },
];
