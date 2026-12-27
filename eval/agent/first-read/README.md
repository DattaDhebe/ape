# Checking whether a file should be opened

The [first policy](../../../profiles/first-read.mjs) selected **1 of 9** named project files. It left three self-contained requests alone but selected **1 of 30** controls. A user explicitly asked to defer the read. We stopped before inference and left this policy out of setup. No savings or accuracy estimates follow from this screen.

The detector rejected an entire request when conditions like “if” occurred in the requirements. It also missed a later instruction to wait. The [second experiment](../opening-read/) treats this first set as development data and uses fresh projects for evaluation.

Run `node --test test/opening-read.test.mjs` to check the original source hashes and reproduce both selection results on these development cases. The [original preflight commit](https://github.com/DattaDhebe/ape/tree/fa9d92a8dbea750192bb23df57b288d1206205d0/eval/agent/first-read) preserves the full unused runner referenced by [the first plan](plan.json). The current runner moved to the second experiment before any model measurements.
