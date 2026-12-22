# Does the local model receive tool results?

The latest repair experiments depend on clients seeing a file read, a save receipt and a test report. Before adding guidance to a successful save, we checked the delivery path with a synthetic project. In **42 streamed calls** both local endpoints counted changes to each of those three results and to every other tested field.

[Numeric counters](results.json) · [Native capture](capture.mjs) · [Provider check](run.mjs)

## What increased the input count

The unmodified call had 5,600 input tokens in Codex and 2,323 in Claude Code. The table gives additional input tokens after appending the same phrase 24 times to one field in a private copy. Counts include cache hits and writes. Both rounds agreed, including when we reversed the client and field order.

| Field | Codex | Claude Code |
| --- | ---: | ---: |
| Top-level role | 96 | 95 |
| Project guidance | 96 | 96 |
| User request | 96 | 96 |
| Tool description | 96 | 96 |
| Path argument description | 96 | 96 |
| Saved function in tool arguments | 96 | 96 |
| File read result | 96 | 96 |
| Save result | 96 | 96 |
| Test report | 96 | 96 |
| Separate later system message | Absent in this client | 96 |

**Limits.** A change in token counts is evidence of input processing. It does not prove exact text, correct instruction priority or a model following the request. This diagnostic measures neither savings nor task accuracy. The two-token response limit keeps probe costs small. No generated actions execute.

A separate direct local chat template check found all six synthetic markers exactly once, including the developer marker. This was Qwen3 4B Instruct on Ollama 0.40.22. The [earlier developer-message issue](../delivery/roles.mjs) concerned a different model, Qwen2.5 Coder 7B. The Codex workspace studies use a top-level instruction field for the local endpoint. The direct template check alone cannot establish equivalence between native API roles.

## Reproduce

Run `node eval/agent/render/run.mjs verify` for offline arithmetic. For a fresh measurement use `node eval/agent/render/run.mjs replicate` with the [pinned Node, client and model versions](../rows/plan.json), Git and the model already available locally. Set `APE_CLAUDE_BIN` if needed.

The native clients run in fresh disposable projects against a mock. Three scripted tool calls read, repair and test one file. The diagnostic varies the final request in memory. A loopback-only Ollama process starts cold for each round, with a 24,576-token context and one slot. Only measured usage and marker counts are published. No prompts, generated replies, client metadata or log files are exported.
