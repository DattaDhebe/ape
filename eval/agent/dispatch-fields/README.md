# Dispatch panel stopped before inference

The [task freeze](https://github.com/DattaDhebe/ape/commit/1cb444068fd9783f8b01e9f0bfb76a5dd0a89c71) preceded the [selector and scoring freeze](https://github.com/DattaDhebe/ape/commit/15267ef4d5699562f62788d4fc44378b9b434347). The first screen failed the [predeclared minimum](plan.json) of two correct selections out of four **in every language**.

| Local selection only | English | Spanish | French | Selected | Wrong value | Unwanted activation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original public row hook | 1/4 | 0/4 | 0/4 | 1/12 | 0 | 0 |
| [Frozen candidate](../../../profiles/field-hook.mjs) | 1/4 | 2/4 | 1/4 | 4/12 | 0 | 0 |

There were 48 new controls, 72 retired controls and nine unrelated tasks. Neither selector activated on any of them. The candidate selected en-4, es-1, es-2 and fr-3. The original selected en-4 alone. These are preflight checks. **No model calls, agent accuracy, token counts or savings** resulted from this panel.

To reproduce the screen from an APE clone, use the original harness in a separate checkout.

```sh
git worktree add --detach ../ape-dispatch 15267ef4d5699562f62788d4fc44378b9b434347
cd ../ape-dispatch
node eval/agent/dispatch-fields/run.mjs --verify
```

The protocol digest was `ded4ba20d580e6eaae8d8015efb5cf737145238330308c25fb3a21d8f59aa0f5`. This panel is retired. The next comparison uses an [independent parcel panel](../parcel-fields/) with different records, questions, controls and non-lookup tasks. The rejected selector is preserved only to reproduce comparisons.
