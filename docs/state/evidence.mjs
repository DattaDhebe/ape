// The caller authenticates the study, matched tasks, settings and workload.
// Each price is the whole arm's spend in integer microdollars, including
// setup at the declared volume, failures, retries and fallback work.
const fields = ['attempts', 'first', 'successes', 'discounted', 'full'];
const own = (obj, key) => Object.getOwnPropertyDescriptor(obj, key)?.value;
const row = obj => obj !== null && typeof obj === 'object' && !Array.isArray(obj);
const reject = reason => ({ eligible: false, reason });

function arm(input) {
  if (!row(input) || Reflect.ownKeys(input).length !== fields.length) return null;
  const result = {};
  for (const key of fields) {
    const value = own(input, key);
    if (!Number.isSafeInteger(value) || value < 0) return null;
    result[key] = BigInt(value);
  }
  const { attempts, first, successes, discounted, full } = result;
  if (!attempts || first > successes || successes > attempts || !discounted || full < discounted) return null;
  return result;
}

function failure(before, after) {
  if (!before.successes || !after.successes) return 'zero-success';
  if (after.first < before.first) return 'first-decline';
  if (after.successes < before.successes) return 'success-decline';
  // Compare cost per success exactly, including equality at 30% savings.
  for (const price of ['discounted', 'full']) {
    if (10n * after[price] * before.successes > 7n * before[price] * after.successes) return price;
  }
}

export function assessEvidence(record) {
  try {
    const rounds = row(record) && own(record, 'rounds');
    if (!Array.isArray(rounds)) return reject('invalid');
    const count = own(rounds, 'length');
    if (!Number.isSafeInteger(count) || count < 2) return reject('insufficient-rounds');
    const total = () => ({ attempts: 0n, first: 0n, successes: 0n, discounted: 0n, full: 0n });
    const original = total(), optimized = total();
    let attempts;
    for (let i = 0; i < count; i++) {
      const pair = own(rounds, i);
      if (!row(pair) || Reflect.ownKeys(pair).length !== 2) return reject('invalid');
      const before = arm(own(pair, 'original')), after = arm(own(pair, 'optimized'));
      if (!before || !after) return reject('invalid');
      attempts ??= before.attempts;
      if (before.attempts !== attempts || after.attempts !== attempts) return reject('unmatched');
      const reason = failure(before, after);
      if (reason) return reject(reason);
      for (const key of fields) {
        original[key] += before[key];
        optimized[key] += after[key];
      }
    }
    // Weight each success equally. Averaging round percentages can hide a loss.
    const reason = failure(original, optimized);
    return reason ? reject(reason) : { eligible: true, reason: 'qualified' };
  } catch {
    return reject('invalid');
  }
}
