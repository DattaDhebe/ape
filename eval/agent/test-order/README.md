# Checking denials and test order

**Keep `testOrder` offline.** It left all 42 controls manual and never swapped timings, but only English `after` met the minimum. In each language, the rule recognized at most half of the requests for tests both before and after a repair.

The [first screen](../test-intent/README.md) informed the new rule. This comparison uses **90 fresh requests** from three authors, with no pooling across screens. Both rules received the same unchanged text for each case. Each language has 8 requests for a full project run to confirm failure before editing and another after saving (`both`), 8 for the final run alone (`after`) and 14 manual controls. Controls include restricted, revoked, ambiguous and unrelated requests.

## Results

Each cell counts matching decisions on this second set. The [plan](plan.json) requires at least 6/8 for each timing in each language, no timing swaps and all controls kept manual.

| Language | Rule | `both` | `after` | Kept manual |
| --- | --- | ---: | ---: | ---: |
| English | `repairIntent` | 3/8 | 3/8 | 13/14 |
| English | `testOrder` | 4/8 | 6/8 | 14/14 |
| Spanish | `repairIntent` | 1/8 | 2/8 | 14/14 |
| Spanish | `testOrder` | 1/8 | 5/8 | 14/14 |
| French | `repairIntent` | 1/8 | 2/8 | 14/14 |
| French | `testOrder` | 1/8 | 3/8 | 14/14 |

Both rules fell back to manual on every missed timing request. The older rule also chose `after` on `en-04` despite a revocation. The new rule kept it manual. The Spanish and French controls from the first screen were excluded from these counts.

Passing would only qualify the rule for a separate matched trial. This screen ran no models or requested tests, granted no permissions and changed no defaults. It measures neither repair quality nor cost.

## Reproduce

From the repository root at [commit `a193aeb`](https://github.com/DattaDhebe/ape/commit/a193aebc6eb0dfac7cd38f1d5ba31f7302289c47), run the following command with Node.js (verified with v24.22.3).

```sh
node eval/agent/test-order/screen.mjs
```

The script verifies source hashes, reruns the first screen and checks for duplicate requests across sets. It prints plan hash `eefe45a0866755c04ba922c9fbc66a95525915c21887c24bbbf350530d1a97e8`, compares both rules on the new cases and reports eligibility as `false`.
