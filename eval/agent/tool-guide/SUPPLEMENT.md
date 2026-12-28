# Completing the tool guide comparison after a rejected client request

We stopped the [original collection](run.mjs) after 105 starts, before grading. This supplement specifies how to account for the interruption and run only the 75 tasks that never started. It leaves the [frozen plan](plan.json), original records, prompts, pricing, client checks and scoring rules unchanged. The full comparison is exploratory. Neither setup can qualify for release from these results.

## What happened

In the first round the Codex guide-only setup produced one unmetered interruption on `suite-code-05`. The original collector retained the known usage, failed delivery and restarted the model cache for the remaining work in the block as planned.

On the final request of the original Claude Code setup in round two, `suite-code-01`, the [local bridge](../workspace/bridge.mjs) rejected a client packet for its model or streaming setting. The error does not identify which setting differed. The rejected packet did not reach inference. The session stopped after three recorded charges totaling 2,773 fresh input tokens, 4,973 cache reads, zero writes and 180 output tokens. There is no final session record. We cannot verify the tool history, final answer or whether an additional call lacked usage.

## How to handle the boundary

- Keep all seven original files read-only. Validate the first six completed blocks, all 14 earlier records and the exact three charges at the interruption. Count the last attempt once as failed. Represent its unverified end in memory with the frozen `unmetered` status and `no-final` category. Retain all known charges. The gap indicates uncertainty, not a claim that the rejected packet incurred a fee. Withhold the affected cost per success and savings.
- Run the [supplemental collector](supplement.mjs) only for five untouched cold blocks, in their scheduled order. Check the pinned clients, installer, runtime, tool settings and scripted probes first. Start a new temporary project root. Neither the interrupted attempt nor any earlier task may be repeated. Keep all new records separate. Reject existing files at the destination.
- Reject any further packet with the wrong model or stream setting. If this occurs after a verified opening and one to seven recorded calls, retain the known charges, fail delivery, mark the ending unverified and end the cache segment. Never forward the packet or change model settings. Stop on a settings error before that boundary or on any other unexpected infrastructure error.
- Match both installed Claude Code openings in round two and all three Codex openings in that round. The original Claude Code opening digests in round two were in memory and lost on exit. The new temporary path can affect context. Flag comparisons against that original setup in round two and pooled as inconclusive at both prices, even for workloads with complete usage. Apply the same precaution to comparisons involving the interrupted Codex guide-only block in round one.
- Use `--supplement` after the action in `publication.mjs` only for this collection. Use the [original runner](run.mjs) and ordinary publication commands for an independent replication.
