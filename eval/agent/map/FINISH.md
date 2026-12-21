# Final 13 project map sessions

This updates the [first supplement](SUPPLEMENT.md) for a second interruption. The [original plan](https://github.com/DattaDhebe/ape/blob/600936a8f40d1ab93a2c550e56e735a347dc2304/eval/agent/map/plan.json), tasks, scoring, prices and client settings remain fixed. No grades were used to choose this boundary.

After the first 23 blocks, the last block (Codex, Map, repeat four) completed one writing task and one repair. The process stopped during `map-extraction-04`. Two calls have final usage totaling 348 fresh input tokens, 10,470 cache reads, zero cache writes and 123 output tokens. There is no final session result or complete tool record. We cannot infer another call or a provider error.

- Preserve all 369 complete attempts and both interruptions. Count both interruptions once as failures with incomplete billing. Keep all known charges. Withhold affected costs per success and savings at both prices. Never rerun a started task.
- Use the [final collector](finish.mjs) to verify the saved boundary, versions, inputs and tools. Use a separate ledger, a new temporary root and a cold cache for the 13 untouched tasks in scheduled order. Leave the original records intact.
- The Codex Map arm now spans temporary roots and a cache restart. Treat Codex comparisons involving Map alone as inconclusive in repeat four and pooled. Standard against Map + role in Codex still shares the same root within each repeat. The first supplement's exclusions for Claude Code remain in force.
- Keep the first three repeats for both clients as a separate descriptive check. The reduced schedule lacks the planned cold-start balance. Use the original runner for independent replications.
