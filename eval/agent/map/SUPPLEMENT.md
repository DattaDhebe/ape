# Completing the project map comparison after a pause

The [original plan](https://github.com/DattaDhebe/ape/blob/600936a8f40d1ab93a2c550e56e735a347dc2304/eval/agent/map/plan.json) fixes 384 sessions. No task was graded before this supplement. The original protocol, client code, tools, prices, tasks, scoring and order remain fixed.

## What stopped

After the first 19 complete blocks, the runner stopped before starting any task in block 20. A fresh process verified the boundary and started that block with a cold cache under a new temporary root. The cause of that first stop is unknown. No attempt or usage was lost at that boundary.

In repeat four, Claude Code with Map + role completed 13 sessions in block 20. Collection was paused during the next repair, `map-code-03`. Three calls have final usage totaling 1,274 fresh input tokens, 2,473 cache reads, zero cache writes and 77 output tokens. There is no final session result or complete tool record. The pause does not establish a provider error or whether another call started.

## Rules for completing the comparison

- Preserve the original 317 complete attempts and all three confirmed charges for attempt 318. Count that attempt once as a failure and never rerun it. Use the frozen `unmetered` status and `no-final` category to represent an unverified end in the supplemental record. Treat spend as a lower bound and withhold affected costs per success and savings at both prices. An unknown charge here means uncertainty about further usage.
- Use the [supplemental collector](supplement.mjs) only for the remaining 66 sessions. Verify the saved boundary, exact versions, original inputs and tools first. Start the last two tasks in block 20 with a cold cache. Run the four complete remaining blocks in scheduled order under the new temporary root. The original files stay read-only. Stop on any unexpected boundary or infrastructure error.
- In Claude Code repeat four, Map, Map + role and Standard span different temporary roots. Map + role also crosses a cache restart. Treat every Claude Code pair as inconclusive in repeat four and pooled, regardless of the arithmetic. Preserve every observed result. In Codex all three setups in each repeat share a temporary root. Repeat four uses a new root compared with earlier repeats.
- Separately show the first three matched repeats as a descriptive check for both clients. This excludes the interrupted repeat and loses the original four-way cold-start balance. Make no deployment decision from this subset. Use the [original runner](run.mjs) in a clean checkout for independent replications.
