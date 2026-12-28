'use strict';

// Page-specific labels and caveats for the shared project study charts.
const workbenchPage = {
  data: typeof workbenchStudy === 'undefined' ? null : workbenchStudy,
  labels: { baseline: 'Stock', counts: 'Short role', optimized: 'Role + reporter' },
  subject: 'short role',
  setups: {
    'baseline-counts': 'Replace the stock role with the short role and keep the same test output.',
    'baseline-optimized': 'Use the short role and a shorter report that runs extra tests only after a focused pass.',
    'counts-optimized': 'Keep the short role. Change the test output and when the extra tests run.',
  },
  note: (agent, before) => agent === 'claude' && before === 'baseline' ?
    ' Claude Code also omits its clean Git status reminder with the short role.' : '',
};
