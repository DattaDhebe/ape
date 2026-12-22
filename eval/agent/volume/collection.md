# Collection and scoring note

The [frozen protocol](https://github.com/DattaDhebe/ape/commit/a42e3ca7681a5a8b11dc8b5d3af333b71ce3666e) covers 18 held-out projects, two repeats, two setups and two local clients. The first launch looked in the wrong local model store. It stopped at model identification before opening a block or starting inference. The second launch used the correct store. Both launches used the same frozen code and model requirement.

## Reading the private ledgers

During collection, a synthetic scoring test found a problem with the original recording command. The [block reader](../checked/run.mjs) validates the plan digest, client, setup, repeat and ordered trial IDs before returning the trials. It discards the validated header. The [scorer](report.mjs) needs the client and setup labels to check whether a clipped test report is possible. Without those labels, even a valid clipped report causes an exception before scoring.

The [recording adapter](record.mjs) calls that same reader for each scheduled block. It restores the client and setup from the validated schedule. It checks the number of blocks and order again, accepts no caller-provided labels and passes each trial array through by reference. The grading logic, thresholds, model requests, receipt checks and charges are unchanged. The [regression test](../../../test/volume-policy.test.mjs) exercises both clients, verifies the trials stay identical and rejects added labels, invalid clip flags, reordered trials and missing blocks.

## Commands

Use a full checkout with the environment specified in [plan.json](plan.json). All projects are disposable synthetic fixtures. Keep local answers, ledgers and reviewer files under the ignored `.agent-local/trials/` directory.

```sh
node eval/agent/volume/run.mjs audit
node eval/agent/volume/run.mjs mock
node eval/agent/volume/run.mjs collect
node eval/agent/volume/evidence.mjs blind
```

Three independent reviewers each fill only the four binary digits in each `checks` field in their own `volume-review-N.local.json` form. The forms hide client, setup and repeat. Record new results privately with `node eval/agent/volume/record.mjs replicate`. Use `node eval/agent/volume/record.mjs record` only to create a new anonymous ledger for publication. Both actions refuse to overwrite existing results.

When the public ledger is available, `node eval/agent/volume/evidence.mjs verify` recomputes the scorecards offline. With the original private ledgers and reviews, `node eval/agent/volume/record.mjs replay` separately checks all grades against the public record. A fresh run may differ.
