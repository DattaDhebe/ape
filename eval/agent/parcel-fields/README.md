# Parcel panel stopped before inference

[Tasks and decision rule](https://github.com/DattaDhebe/ape/commit/2e6f4edcc7a68a1825b37f3c9be7104e4a633b28) were frozen before the [candidate and harness](https://github.com/DattaDhebe/ape/commit/f17a8bea2dc7245e255d6d48393a17963d8c47a2). This panel used new public examples after the [dispatch rejection](../dispatch-fields/README.md).

| Selector on parcel questions | English | Spanish | French | Correct selections |
| --- | ---: | ---: | ---: | ---: |
| Original | 2/4 | 0/4 | 0/4 | 2/12 |
| Dispatch | 3/4 | 1/4 | 2/4 | 6/12 |
| Parcel | 3/4 | 1/4 | 3/4 | 7/12 |

All selectors made zero wrong selections and stayed silent on 48 new controls, 72 retired controls and nine unrelated tasks. Parcel recognized en-1, en-2, en-3, es-2, fr-1, fr-2 and fr-4. The candidate adds a separate check for literal answer formatting. Its one extra match over Dispatch came in French. **Spanish missed the minimum of two out of four.** Neither client ran a model on this panel. The [planned 168 trials](plan.json) did not take place.

Run `node eval/agent/parcel-fields/run.mjs --verify` to check the frozen panel. The protocol digest is `f5b6dc6c603f0a00fc6cb790999a86b9dc6cf2aac524050c92e3d47c32d833b5`. The panel is retired. [Compare both decisions and the separate practice checks](../field-screen/README.md).
