# Does the field hook recognize new wording?

[Compare languages in the demo](https://dattadhebe.github.io/ape/row-hook/#languages) · [Check private examples offline](../../../docs/tools.md#test-your-own-wording-offline) · [Earlier cost and accuracy trial](../hook-delivery/README.md)

**Both candidates fell short.** Normal APE setup leaves them off. Neither panel measured agent accuracy, tokens, provider bills or cost per successful task. There were zero inference attempts. Savings are undefined.

| Public question set | Local selector | English | Spanish | French | Matched | Missed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Dispatch](../dispatch-fields/README.md) | Original | 1/4 | 0/4 | 0/4 | 1/12 | 11/12 |
| Dispatch | Dispatch | 1/4 | 2/4 | 1/4 | 4/12 | 8/12 |
| [Parcel](../parcel-fields/README.md) | Original | 2/4 | 0/4 | 0/4 | 2/12 | 10/12 |
| Parcel | Dispatch | 3/4 | 1/4 | 2/4 | 6/12 | 6/12 |
| Parcel | Parcel | 3/4 | 1/4 | 3/4 | 7/12 | 5/12 |

Compare selectors within a single question set. The two panels used separate 36-row tables, questions, negative controls and unrelated tasks. Each was written independently and frozen before its candidate was evaluated. The original selector used a small set of request patterns. Dispatch recognized a larger vocabulary. Parcel checked exact-answer phrasing separately. We did not run the later candidate on the retired dispatch panel. The 24 lookups used in development are excluded.

## What stopped the trials?

Each plan required two matches in **every** language, zero wrong selections and zero activations on controls or unrelated work. Dispatch missed in English and French. Parcel missed in Spanish. Four questions per language make these small screening tests. They cannot establish population-wide accuracy.

- All five comparisons selected the intended ID and field whenever they activated. The designated candidate also had to produce the exact serialized public value.
- All five stayed silent on 48 new negatives, 72 older regression examples and nine unrelated requests per panel. The regression examples were reused, so count them only once across panels.
- Each panel had three code repairs, three exact classifications and three writing requests. The offline checks ran the public and hidden tests on buggy and reference code. No agent attempted these tasks. There were no retries or costs to divide by a success count.

## Reproduce the decisions

In a source checkout with Node.js 24.22.3, use the following commands. They need no models or client accounts.

```sh
node eval/agent/dispatch-fields/run.mjs --verify
node eval/agent/parcel-fields/run.mjs --verify
node eval/agent/field-screen/report.mjs --check
node --test test/field-screen.test.mjs test/field-check.test.mjs
```

A successful verification means the inputs were checked. Read `Eligible for inference` for the decision. The [report](report.mjs) pins both digests and checks that both decisions remain false. Its `--write` option regenerates only [aggregate language counts](../../../docs/row-hook/screens.mjs). Preserve both frozen panels. Use fresh cases for future candidates.

## Did the hooks work in the clients?

A separate [installation check](practice.mjs) used three simple practice lookups and their refusals per candidate, one pair per language. Each request opened once without a hook and once with it in an isolated project. The local bridge inspected the client's first outgoing message and blocked inference. It checked the original request, project instructions, tool inventory, public field value, role and opening match. Each temporary install was checked and undone.

| Client | Fresh openings | Correct positive attachments | Silent refusals with hook | Silent baseline | Matched pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex CLI 0.177.4 | 24 | 6/6 | 6/6 | 12/12 | 12/12 |
| Claude Code 2.1.351 | 24 | 6/6 | 6/6 | 12/12 | 12/12 |

These hand-picked practice examples check delivery only. The held-out failures stand. To repeat the practice check on Windows, use Git, Node.js 24.22.3 and the client versions above. Put Codex on PATH, point `APE_CLAUDE_BIN` at the Claude Code executable and allow loopback and disposable project edits.

```sh
node eval/agent/field-screen/practice.mjs
```

The experimental installers are kept for reproduction. In a disposable project with a trusted public table, each supports preview, `--agent codex`, `--agent claude` or both, `--check`, a single piped request with `--check --probe`, and `--undo --yes`. Use the same checkout and installer for undo. The original row installer, Dispatch (`field-setup.mjs`) and Parcel (`parcel-setup.mjs`) refuse to take over each other's files. A hook sees prompts and can send public data to the configured model. Use [the offline checker](../../../docs/tools.md#test-your-own-wording-offline) to inspect coverage without installing anything.
