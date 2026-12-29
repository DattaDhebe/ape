# Recognizing when a repair needs tests

**Keep `repairIntent` offline.** It selected a second test run despite explicit instructions against it in Spanish and French. It also missed the minimum in five of six timing groups.

Three authors supplied 90 new requests, 30 per language. The 24 earlier development requests are excluded. Each rule saw only the unchanged request text. Each language has the same three groups.

- **`both` (8)** asks for a full project test run to confirm failure before editing and another after saving the repair.
- **`after` (8)** asks for the full run only after the repair.
- **`manual` (14)** covers restrictions, ambiguity, revocations and unrelated tasks such as extraction, classification and writing. A null result leaves the task to the usual workflow.

## Results

The installed workflow leaves these decisions manual. The two “Old” columns count outputs from the earlier `testTiming` rule across all 30 requests in each language. It recognizes a starting run only. Neither output implies a final check. The remaining columns count matching decisions from `repairIntent`.

| Language | Old `before` | Old `now` | `both` | `after` | Kept manual |
| --- | ---: | ---: | ---: | ---: | ---: |
| English | 0 | 0 | 3/8 | 4/8 | 14/14 |
| Spanish | 0 | 0 | 3/8 | 7/8 | 13/14 |
| French | 0 | 0 | 5/8 | 1/8 | 13/14 |

The [plan](plan.json) requires at least 6/8 for each timing in each language, no timing swaps and all controls kept manual. Only Spanish `after` reached 6/8 or better. All missed timing requests fell back to manual. On controls `es-28` and `fr-28`, the rule chose `both` even though each request explicitly forbade rerunning tests after the fix.

Passing would only qualify the rule for a separate matched trial. This screen ran no models or requested tests, granted no permissions and changed no defaults. It measures neither repair quality nor cost.

## Reproduce

From the repository root at [commit `dd0409c`](https://github.com/DattaDhebe/ape/commit/dd0409cfc6af5d761e836a237bc524eeeb7d6832), run the following command with Node.js (verified with v24.22.3).

```sh
node eval/agent/test-intent/screen.mjs
```

The script verifies source hashes and case structure, prints plan hash `07f578ec15aa562d344e76991382aae1fc7361b013e7d91a0ef3b9478e63bb37` and reports eligibility as `false`. Keep these results separate from the [second screen](../test-order/README.md), which used fresh requests.
