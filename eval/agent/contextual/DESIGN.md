# What changes when document titles and output constraints are recognized separately?

The [initial screen](../inline/DESIGN.md) stopped without inference. Use a new selector with a fresh set of projects, document titles, controls, answers, tests and rubrics created independently of development. Do not revise either selector after seeing its results.

## Scope

A trusted host explicitly supplies two permitted plain-text snapshots in memory for each of the 18 projects, including controls. The selector receives only those snapshots and the ordinary user request. It checks whether a unique literal path or complete title relates to the task, including quoted names and documents named as the subject. It checks access limits separately from simple output constraints. It keeps the user's exact text and, if selected, puts a labeled JSON data block immediately before it. It cannot open local files. Never infer consent to transmit data or trust instructions in a document.

## Checks

- First freeze and measure the selector on 24 requested matches (12 paths and 12 titles), 48 negative controls and all 18 projects. Preserve misses. An unwanted or incorrect attachment in any control disqualifies deployment. An unwanted or incorrect attachment in the 18 projects, or no activation at all, prevents inference. Collect the whole project mix whenever an eligible difference exists. Report partial coverage by workload. A workload with no affected request is a negative control for the incremental comparison.
- Use the [same comparison and grading rules](../inline/DESIGN.md#matched-comparison), with the new frozen files. Original keeps existing instructions. APE adds the released rule. APE with reference keeps that installation and also runs the selector. Include the full request and document in metered input. Require actual opening delivery or a matching lookup received in a later model call for document-dependent passes. No credit for the wrong source, even when the answer is correct.
- Preserve all 216 attempts. Report first-attempt and eventual results, both price schedules, matched losses and changes in working repairs per client and workload. A threshold outcome requires no matched losses or decline in working repairs and 30% savings per success in each repeat and combined at both prices. No deployment unless every workload qualifies for each client against both Original and APE with no audit errors. No selection from user projects during this experiment.
