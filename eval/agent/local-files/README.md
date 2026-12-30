# Can an exact file lookup understand ordinary phrasing?

[Protocol frozen before selection](https://github.com/DattaDhebe/ape/commit/ec3cce322aa91a927262694502d70d6d68b2ce77) · [Public requests](tasks.json) · [Exceptions](controls.json) · [Different approach using an approved example](../known-query/README.md)

**The selector missed all eight intended lookups.** It correctly deferred all four operations that needed an agent and all 64 negative cases. The study stopped before inference. No token counts, accuracy changes or model savings can be inferred from this offline check. This parser is excluded from normal setup and from the published package.

| Language | Answered exactly | Needed agent and deferred | Negative controls deferred |
|---|---:|---:|---:|
| English | 0/2 | 1/1 | 16/16 |
| Spanish | 0/2 | 1/1 | 16/16 |
| French | 0/2 | 1/1 | 16/16 |
| Japanese | 0/2 | 1/1 | 16/16 |

The [recognizer](../../../docs/fields/languages.mjs) required a literal path, requested keys and JSON output. It could select one exact record from an array or copy top-level fields. The whole request had to match. Natural introductions, descriptions between clauses and additional wording about the desired format all limited coverage. It would be unsafe to strip arbitrary clauses simply to recognize more requests.

The [frozen gate](screen.json) required at least three exact local answers including a non-English request, no incorrect answer, no local selection on tasks requiring the agent and no recognized negative controls. The test author and recognizer author worked separately. No wording was tuned after opening the cases. The subsequent [record lookup trial](../known-query/README.md) uses four new projects, a different selector and independent requests.

To reproduce from the repository root with Node.js 24 and Git, run `node eval/agent/local-files/panel.mjs`. It verifies the hashes of the inputs, creates disposable local repositories and prints selection counts. Run `node --test test/local-files-selector.test.mjs test/local-files-score.test.mjs` for the separate development and scoring tests.
