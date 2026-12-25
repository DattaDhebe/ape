# Should the agent open this document?

[Browse every request and its input size](https://dattadhebe.github.io/ape/contextual/handbook.html) · [Frozen plan](plan.json) · [Per-request observations](openings.json)

**Keep automatic attachments off.** A local selector supplied the right document in 3 of 36 requests. It missed every classification and writing request. It left 72 of 72 controls unchanged. Both clients received what the selector prepared. The study stopped before inference, so it says nothing about answer accuracy or cost per correct task.

## What the selector missed

Two independent authors wrote [36 requests requiring a file](positive.json) and [72 controls](negative.json) without seeing the selector. The [three fictional files](documents.json) were available together. We froze the code, inputs and thresholds in [b4d93f6](https://github.com/DattaDhebe/ape/commit/b4d93f6e442bafae18e1ee0056be960ce9dfa808) before running this comparison.

Each workload needed at least six correct selections out of twelve. One wrong file or unwanted attachment would also stop the trial.

| Request | Right file | Missed file | Wrong file |
| --- | ---: | ---: | ---: |
| Extraction | 3 | 9 | 0 |
| Classification | 0 | 12 | 0 |
| Writing | 0 | 12 | 0 |

Only requests 3, 5 and 6 got a file. For example, request 3 explicitly asked for priority labels from `rules/priority.txt`. Request 13 described a sign-in outage and asked which priority the same policy assigned. The selector missed the second request. A constraint like “no year added” in request 1 also tripped a broad exclusion. The prompts and outcomes in the viewer let you check all 33 misses.

| Control | Unchanged | Requests naming an approved path at least once |
| --- | ---: | ---: |
| Deferred | 12/12 | 8 |
| Ambiguous | 12/12 | 0 |
| Code changes | 12/12 | 12 |
| Indirect | 12/12 | 10 |
| Restricted | 12/12 | 7 |
| Unrelated | 12/12 | 5 |

Only 42 controls named a complete approved path. One of those named it twice. The remaining 30 include titles, different paths and similar names such as `shipping.md.bak`. Zero unwanted attachments on this set cannot establish safety for arbitrary requests. We kept the [earlier selector](../contextual/README.md) and its separate failure visible. Neither version ships in the standard setup.

## What reached each client

The test host ran [the prototype](../../../profiles/handbook.mjs) once per fresh request. The owner had approved the exact bytes of each short text file for this synthetic read-only test. A matching path still needed a matching SHA-256 digest. A miss or failed check kept the original message. On a match, the host added a short label and JSON data above the original request in the user message. Neither an instruction file nor a hook supplied document text. This requires a trusted project without concurrent writers. Labeling data cannot guarantee how a model will interpret it.

| Client | Fresh openings | Attachments | Unchanged | User text before → after |
| --- | ---: | ---: | ---: | ---: |
| Codex CLI 0.177.4 | 108 | 3 | 105 | 2,457 → 2,688 |
| Claude Code 2.1.351 | 108 | 3 | 105 | 2,457 → 2,688 |

There were **108 distinct requests**. Each went to both clients. The host chose the source before the client started. Both received the same user text, kept the existing policy and APE rule once, and exposed their native coding tools. The provider rejected each call on loopback. No model generated an answer or ran a tool.

The three attachments added 75, 81 and 75 reference tokens respectively. These are `o200k_base` counts for the final user text alone. Framing, instructions, tools, caching, answers and retries are outside this count. There was no model bill and there is no estimate of end-to-end savings.

## Reproduce

From a checkout, use Node.js 22 or 24 for the offline checks.

```sh
node eval/agent/handbook/screen.mjs
node eval/agent/handbook/activation.mjs verify
node --test test/handbook.test.mjs test/handbook-study.test.mjs
node scripts/export-handbook.mjs
```

Expect `eligible: false`. The verifier checks the plan, source hashes, selected paths, byte differences and recorded deliveries. The export checks the hash of the recorded observations. The tests compare all 40 viewer filter combinations against those observations. The offline verifier does not retokenize the messages.

To repeat the native checks, use Git, Node.js 24.22.3, the client versions above and `js-tiktoken@1.0.21` available to Node's `require`. Put `codex` on your path. For Claude Code, put `claude` on your path or set `APE_CLAUDE_BIN` to the executable. The test creates disposable projects and isolated client homes. It requires no account, key or downloaded model.

```sh
node eval/agent/handbook/activation.mjs replay
node eval/agent/handbook/channels.mjs
```

The first command repeats the original 216 openings and compares every row, including token counts. The [supplemental check](channels.mjs) repeats those cases with the [combined setup command](../setup-cost.md), retokenizes both messages and searches the rest of the provider request for the titles and sentences of all three files. All 216 rechecks passed. These repetitions add no new examples to the selection score. No raw client requests or session logs are published.
