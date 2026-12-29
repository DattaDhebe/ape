# Can a small tested edit help a coding agent?

We will test whether a syntax-aware search can identify repairs worth showing to an agent. This screen measures the proposed edits. It cannot establish agent accuracy, token savings or cost.

## Research decision

The [Agentless study](https://arxiv.org/abs/2407.01489) separated finding relevant code, proposing changes and checking them. The [SWE-agent study](https://arxiv.org/abs/2405.15793) tested how the interface for reading, editing and running tests affects results. APE's [earlier comparison suggestions](../edges/README.md) increased the number of verified deliveries without increasing the number of working repairs. In a [separate Defects4J study](https://arxiv.org/abs/1811.02429), patches could pass visible tests and still be incorrect.

Use [Acorn](https://github.com/acornjs/acorn) for local parsing. The [mutation operators documented by Stryker](https://stryker-mutator.io/docs/mutation-testing-elements/supported-mutators/) inform the search. The integration implements its own bounded alternatives. It does not depend on an external scoring service.

## Freeze before looking at results

- Three independent authors each create six small projects in English, Spanish and French. Every project has an ordinary request, one broken function, two focused tests, three regression checks and eight withheld checks. Verify the starting failure in both suites and a working reference. Preserve input. Never use the request, reference, withheld tests or task ID to select edits. Use all 18 tasks. The estimates describe this sample of small functions only.
- Separately replay all 42 previous projects with the same two visible suites at [ca7f739](https://github.com/DattaDhebe/ape/commit/ca7f7391e118dd00ccf389d6acb1117500d59dc7). These informed the design and count only as development evidence.
- Compare the [earlier scanner](../../../profiles/comparison.mjs) using two cases, Acorn using those same two, and Acorn requiring both suites. The two-case methods select a unique passing candidate. For five cases, require both passing and failing checks in each starting suite, one passing candidate overall and repeatable results for the original and selected copy. Maximum 24 alternatives. Withhold a hint on ambiguity, incomplete checks or no match.
- For each method, count a success only if the selected edit passes all 13 cases. A proposal failing any of these counts as wrong. Report coverage, wrong proposals, abstentions and individual results. Count different candidate edits passing the same visible tests as ambiguous even if they might be equivalent. No edits are written to the project.
- Proceed to a matched native pilot only if the five-case method has at least three correct proposals on the 18 new tasks and no wrong proposals. This is a minimum signal for another experiment. Keep the feature out of automatic setup. Do not tune on the held-out set. If the check fails, publish it and do not spend model calls on the failed candidate.

## Native pilot if the screen passes

Use the full set of 18 projects in a local tool-enabled comparison. A trusted host can make a tested suggestion available to the agent. The agent must still save working code and verify it. Preserve the original context wherever there is no suggestion. Include both clients, two reversed rounds, 200 expected uses per local setup, all actual calls including failed attempts and corrections, and time spent in local checks. Freeze the precise host behavior and delivery criteria before inference. Report both discounted and full-price input and every lost pass. Keep the cross-workload goal open until all workloads qualify separately.
