# Does providing a requested reference up front improve cost per correct task?

Freeze the [selector](../../../profiles/reference.mjs), [independent controls](controls.json), [document tasks](tasks.json) and [repairs](repairs.json) before opening any selection results. Never tune on these projects. Run `node eval/agent/inline/audit.mjs` to score selection offline.

## Before inference

Each synthetic project has two public text files. A trusted host approves the exact contents of both in advance. The selector sees their paths, titles, text and the unmodified request. A positive case requires the correct document. File 02 is named by path and 03–04 by title per document workload. Nine controls in the study require no reference, including six edits. An independent set has 16 positives and 32 controls. It never enters inference.

- Stop before model calls if a wrong or unwanted document would be supplied in the 18 projects, if fewer than five of the nine documents match or if any document workload has zero matches.
- Any unwanted or wrong selection in the separate audit disqualifies adoption, regardless of inference results. If eligible, still measure the effect on the approved synthetic projects. Reject unverifiable delivery. All file contents and model calls stay local.
- A selected document must reach the native opening request exactly once, with original text intact. Explicit tool lookups count only when the right tool response reaches a later metered call. Receiving source text alone cannot pass the task.

## Matched comparison

Keep existing instructions alone, add the current APE coding rule, then compare the same installation with automatic reference selection. Each setup uses the same five project tools. Use fresh Codex CLI 0.177.4 and Claude Code 2.1.351 sessions with the same local Qwen3 4B Instruct, Ollama 0.40.22, temperature zero, 24,576 context and 2,048 output tokens per call. Two repeats per task and setup give 216 sessions. Interleave tasks and reverse task, setup and client order on repeat two. Start a cold server per 18 attempts, with one warm slot inside each block. Compare all 72 triples of openings.

Use the [previous scoring rules](../grounded/plan.json) including strict repairs, typed objects, exact labels, blinded four-criterion writing reviews, eight calls per attempt, no external retries, setup once at 200 uses, both price schedules, metering and interruption handling. Include every failed attempt and correction. Keep zero-success costs undefined. Score Original → APE with reference, Original → APE, and APE → APE with reference. Report per client, repeat and workload. Never attribute a change to selection where it did not activate. The [goal](../../../GOAL.md) requires 30% savings per success with no matched first-pass loss or decline in working fixes at both prices and in both repeats and combined. Keep the current setup unless all requirements hold.
