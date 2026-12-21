# Does a list of project paths reduce the cost of correct work?

**Keep the standard setup.** The path list alone increased file listings on both clients. With a shorter role, both clients read the required document on all 24 document tasks. They also solved fewer repairs. Neither setup met the goal across workloads.

[Explore each comparison](https://dattadhebe.github.io/ape/agents/#map) · [Frozen plan](plan.json) · [Public records](evidence.json) · [Reproduce the results](#reproduce-the-results)

## What changed

- **Codex** passed 13 of 64 tasks with Standard, 17 with Map and 23 with Map + role. Standard and Map + role had matched conditions within each repeat. The combined setup cut estimated cost per pass by 62.8% at discounted rates and 70.5% at full input rates. Its shorter inputs across calls and higher total pass count outweighed 42 additional model calls. But repairs fell from 5/16 to 1/16. Cost per correct repair rose 142.8% at discounted rates.
- **Writing in Codex** was the only workload in the matched four-repeat comparison to clear the 30% threshold in every repeat at both prices. Map + role raised writing passes from 4/16 to 12/16. Both setups passed 4/8 self-contained tasks. Verified document passes rose from 0/8 to 8/8. Classification saved 32.5% overall at discounted rates but cost more in two repeats. Neither client passed a Standard extraction, so there is no baseline cost per correct extraction.
- **Claude Code** passed 17 of 64 tasks with Standard, 14 with Map and 16 with Map + role. Map confirmed the right document in 20 of 24 cases and passed none of them. Map + role passed 12 document tasks but lost all four Standard classification passes. Writing improved from 4/16 to 8/16 while self-contained writing fell from 4/8 to 0/8. This regression alone rules out promotion.
- **The first three repeats** show the repair losses even without the interruptions. Map + role took Codex from 3/12 to 0/12 repairs and Claude Code from 6/12 to 3/12. A new study would need to preserve the repair workflow and separately test whether an agent can select the writing behavior reliably.

## Reading the results

We recorded 862 metered model calls across 384 attempts. Of 382 completed sessions, 100 passed and 282 failed the checks. Two more sessions stopped before delivery and count as failures. The three reviewers agreed on all four checks for all 30 distinct writing responses. The repeated projects and AI reviews limit how well these numbers generalize.

**Inconclusive comparisons** include every Claude Code pair and both Codex pairs involving Map alone in repeat four and across all four repeats. Project paths changed during collection. We show descriptive estimates for complete usage only. A lower bound marks recorded spend where final usage is unknown. See [interruptions](#interruptions) for details.

## All four repeats at discounted rates

| Client | Setup | Passes | Accuracy | Known spend | Cost per pass | Savings vs Standard | Savings vs Standard at full input |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Standard | 13/64 | 20.3% | $0.132170 | $0.010167 | — | — |
| Codex | Map | 17/64 | 26.6% | ≥$0.181664 | undefined | undefined | undefined |
| Codex | Map + role | 23/64 | 35.9% | $0.087027 | $0.003784 | +62.8% | +70.5% |
| Claude Code | Standard | 17/64 | 26.6% | $0.186267 | $0.010957 | — | — |
| Claude Code | Map | 14/64 | 21.9% | $0.224614 | $0.016044 | -46.4% | -76.6% |
| Claude Code | Map + role | 16/64 | 25.0% | ≥$0.124815 | undefined | undefined | undefined |

The estimated dollar amounts use illustrative local token rates. First-pass and eventual accuracy are equal. Only the Codex comparison of Standard with Map + role stayed matched across all four repeats.

## Recorded activity across all four repeats

| Client | Setup | Listings | Verified document hits | Document passes | Fresh input | Cache reads | Cache writes | Output | Metered calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Standard | 16 | 0/24 | 0/24 | 30,754 | 599,161 | 0 | 10,375 | 116 |
| Codex | Map | 30 | 18/24 | 3/24 | 51,496 | 745,604 | 0 | 13,902 | 145 |
| Codex | Map + role | 33 | 24/24 | 14/24 | 30,980 | 292,906 | 0 | 6,689 | 158 |
| Claude Code | Standard | 16 | 0/24 | 0/24 | 134,239 | 101,044 | 0 | 10,481 | 109 |
| Claude Code | Map | 36 | 20/24 | 0/24 | 141,684 | 198,380 | 0 | 15,773 | 152 |
| Claude Code | Map + role | 43 | 24/24 | 12/24 | 79,760 | 148,230 | 0 | 7,558 | 182 |

Listings count calls to `list_files`. Verified document hits and passes cover only non-code tasks that required a document. Tool counts exclude the two interrupted tasks. Usage includes all their recorded calls.

## Matched repeats 1–3 with discounted / full input savings per pass

| Client | Workload | Passes for Standard → Map → Map + role | Standard → Map | Standard → Map + role | Map → Map + role |
| --- | --- | --- | --- | --- | --- |
| Codex | Code | 3/12 → 4/12 → 0/12 | +21.4% / +24.2% | undefined / undefined | undefined / undefined |
| Codex | Extraction | 0/12 → 3/12 → 3/12 | undefined / undefined | undefined / undefined | +56.6% / +63.3% |
| Codex | Classification | 3/12 → 3/12 → 5/12 | -73.2% / -57.8% | +45.3% / +51.7% | +68.4% / +69.4% |
| Codex | Writing | 3/12 → 3/12 → 9/12 | -115.5% / -79.7% | +60.2% / +77.4% | +81.5% / +87.4% |
| Claude Code | Code | 6/12 → 5/12 → 3/12 | -29.0% / -32.2% | -11.1% / -29.7% | +13.9% / +1.9% |
| Claude Code | Extraction | 0/12 → 0/12 → 3/12 | undefined / undefined | undefined / undefined | undefined / undefined |
| Claude Code | Classification | 3/12 → 3/12 → 0/12 | -32.3% / -121.7% | undefined / undefined | undefined / undefined |
| Claude Code | Writing | 3/12 → 3/12 → 6/12 | -16.2% / -62.2% | +64.4% / +38.7% | +69.4% / +62.2% |

This subset omits repeat four for both clients. It loses the original cold-start and setup-order balance. Positive percentages indicate savings. Negative percentages indicate a higher cost per pass. An undefined value means at least one cost per pass is unavailable.

## Codex passes with repeat counts in parentheses

| Workload | Setup | Passes | Inline passes | File passes | Metered calls | Discounted cost per pass | Full input cost per pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Code | Standard | 5/16 (1, 1, 1, 2) | — | 5/16 (1, 1, 1, 2) | 65 | $0.016178 | $0.078742 |
| Code | Map | 6/16 (1, 1, 2, 2) | — | 6/16 (1, 1, 2, 2) | 64 | $0.014066 | $0.065440 |
| Code | Map + role | 1/16 (0, 0, 0, 1) | — | 1/16 (0, 0, 0, 1) | 66 | $0.039278 | $0.155818 |
| Extraction | Standard | 0/16 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 16 | undefined | undefined |
| Extraction | Map | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 31 | undefined | undefined |
| Extraction | Map + role | 4/16 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 4/8 (1, 1, 1, 1) | 32 | $0.004268 | $0.017091 |
| Classification | Standard | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 16 | $0.004056 | $0.021710 |
| Classification | Map | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 24 | $0.008461 | $0.034270 |
| Classification | Map + role | 6/16 (1, 2, 2, 1) | 4/8 (1, 1, 1, 1) | 2/8 (0, 1, 1, 0) | 32 | $0.002736 | $0.011355 |
| Writing | Standard | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 19 | $0.004461 | $0.025758 |
| Writing | Map | 3/16 (1, 1, 1, 0) | 0/8 (0, 0, 0, 0) | 3/8 (1, 1, 1, 0) | 26 | $0.008676 | $0.047762 |
| Writing | Map + role | 12/16 (3, 3, 3, 3) | 4/8 (1, 1, 1, 1) | 8/8 (2, 2, 2, 2) | 28 | $0.001188 | $0.004861 |

### Codex savings per pass

| Workload | Comparison | Discounted | Discounted by repeat | Full input | Full input by repeat |
| --- | --- | --- | --- | --- | --- |
| Code | Standard → Map | +13.1% | -1.8% / -6.6% / +46.6% / -3.0% | +16.9% | -0.6% / -1.3% / +49.3% / +4.0% |
| Code | Standard → Map + role | -142.8% | undefined / undefined / undefined / -12.4% | -97.9% | undefined / undefined / undefined / +15.2% |
| Code | Map → Map + role | -179.2% | undefined / undefined / undefined / -9.1% | -138.1% | undefined / undefined / undefined / +11.6% |
| Extraction | Standard → Map | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Extraction | Standard → Map + role | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Extraction | Map → Map + role | undefined | +54.4% / +59.6% / +54.1% / undefined | undefined | +63.2% / +63.4% / +63.2% / undefined |
| Classification | Standard → Map | -108.6% | -105.1% / -118.2% / -43.9% / -273.9% | -57.9% | -56.6% / -58.3% / -58.6% / -57.9% |
| Classification | Standard → Map + role | +32.5% | -21.2% / +39.5% / +65.8% / -47.9% | +47.7% | +22.5% / +61.3% / +56.7% / +27.8% |
| Classification | Map → Map + role | +67.7% | +40.9% / +72.3% / +76.2% / +60.4% | +66.9% | +50.5% / +75.5% / +72.7% / +54.2% |
| Writing | Standard → Map | -94.5% | -115.6% / -115.6% / -115.3% / undefined | -85.4% | -79.7% / -79.7% / -79.7% / undefined |
| Writing | Standard → Map + role | +73.4% | +60.1% / +60.1% / +60.2% / +84.0% | +81.1% | +77.4% / +77.4% / +77.4% / +87.4% |
| Writing | Map → Map + role | +86.3% | +81.5% / +81.5% / +81.5% / undefined | +89.8% | +87.4% / +87.4% / +87.4% / undefined |

## Claude Code passes with repeat counts in parentheses

| Workload | Setup | Passes | Inline passes | File passes | Metered calls | Discounted cost per pass | Full input cost per pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Code | Standard | 9/16 (2, 2, 2, 3) | — | 9/16 (2, 2, 2, 3) | 61 | $0.009156 | $0.019164 |
| Code | Map | 6/16 (3, 1, 1, 1) | — | 6/16 (3, 1, 1, 1) | 64 | $0.014427 | $0.030937 |
| Code | Map + role | 4/16 (1, 1, 1, 1) | — | 4/16 (1, 1, 1, 1) | 71 | undefined | undefined |
| Extraction | Standard | 0/16 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 16 | undefined | undefined |
| Extraction | Map | 0/16 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 32 | undefined | undefined |
| Extraction | Map + role | 4/16 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 4/8 (1, 1, 1, 1) | 40 | $0.007644 | $0.014245 |
| Classification | Standard | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 16 | $0.008717 | $0.008789 |
| Classification | Map | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 32 | $0.011490 | $0.019408 |
| Classification | Map + role | 0/16 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 0/8 (0, 0, 0, 0) | 39 | undefined | undefined |
| Writing | Standard | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 16 | $0.008397 | $0.008469 |
| Writing | Map | 4/16 (1, 1, 1, 1) | 4/8 (1, 1, 1, 1) | 0/8 (0, 0, 0, 0) | 24 | $0.009757 | $0.013737 |
| Writing | Map + role | 8/16 (2, 2, 2, 2) | 0/8 (0, 0, 0, 0) | 8/8 (2, 2, 2, 2) | 32 | $0.002987 | $0.005193 |

### Claude Code savings per pass

| Workload | Comparison | Discounted | Discounted by repeat | Full input | Full input by repeat |
| --- | --- | --- | --- | --- | --- |
| Code | Standard → Map | -57.6% | +28.4% / -115.1% / -115.1% / -195.0% | -61.4% | +26.6% / -120.5% / -120.5% / -201.7% |
| Code | Standard → Map + role | undefined | -10.7% / -11.3% / -11.3% / undefined | undefined | -29.4% / -29.8% / -29.8% / undefined |
| Code | Map → Map + role | undefined | -54.6% / +48.3% / +48.3% / undefined | undefined | -76.4% / +41.1% / +41.1% / undefined |
| Extraction | Standard → Map | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Extraction | Standard → Map + role | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Extraction | Map → Map + role | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Classification | Standard → Map | -31.8% | -32.2% / -32.2% / -32.6% / -30.3% | -120.8% | -121.5% / -121.5% / -122.2% / -118.3% |
| Classification | Standard → Map + role | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Classification | Map → Map + role | undefined | undefined / undefined / undefined / undefined | undefined | undefined / undefined / undefined / undefined |
| Writing | Standard → Map | -16.2% | -16.2% / -16.2% / -16.2% / -16.2% | -62.2% | -62.2% / -62.2% / -62.2% / -62.3% |
| Writing | Standard → Map + role | +64.4% | +64.4% / +64.4% / +64.4% / +64.4% | +38.7% | +38.7% / +38.7% / +38.7% / +38.7% |
| Writing | Map → Map + role | +69.4% | +69.4% / +69.4% / +69.4% / +69.4% | +62.2% | +62.2% / +62.2% / +62.2% / +62.2% |

## How we measured it

We published the [plan and file hashes](https://github.com/DattaDhebe/ape/blob/600936a8f40d1ab93a2c550e56e735a347dc2304/eval/agent/map/plan.json) before collection. We held out 16 small synthetic projects, four per workload. Repeating each four times measures variability on the same projects. It does not give us 64 independent projects.

- **Standard** keeps the client’s default role and the project’s instructions.
- **Map** appends a sorted list of paths already available to the client through `list_files` and a suggestion to read a relevant file directly. It adds no file contents. The [local rule](../../../profiles/project-map.mjs) skips unsupported inputs, including more than 12 paths or a serialized list over 384 characters. All 16 projects fit.
- **Map + role** also substitutes one short role that names the five available tools. This tests a specialized local host. The regular installer never replaces the client’s role. Comparing Map with Map + role isolates the role change in the presence of a map.

Codex CLI 0.177.4 and Claude Code 2.1.351 ran the same local Qwen3 4B Instruct model in Ollama 0.40.22. Both requested temperature zero. Each session had a fresh Git project and client home. All setups kept the same ordinary request, project rules, reasoning settings and five local tools to list, search, read, write and check. Only one JavaScript file was writable on repair tasks. No personal settings, external account, shell tool, hosted inference, extra optimizer call or output rewrite was used.

Two fresh scripted sessions per client and setup checked the initial inputs, verified source access and exercised saving a broken change, failing a test, repairing the file and passing. The measured sessions used the actual local model. Each 16-session block started with a fresh server, a cold cache and one warm slot. We matched project order, rotated which workload started cold and balanced which setup ran first in each pair. Cache contents can diverge as sessions take different actions.

### Pass criteria

Each session counts as one attempt. It includes up to eight provider calls with a 16,384-token context and up to 2,048 generated tokens per call. We counted tool turns and internal repairs. There were no external retries, so first-pass and eventual accuracy are identical. Failures stay in the denominator.

- A code repair must save a change that passes two public and eight hidden executable tests.
- Extraction requires exact JSON keys, values and types. Classification requires the exact case-sensitive label.
- Three independent AI reviewers graded each distinct writing response without seeing the setup. Every one of four criteria required a majority.
- Half the requests in each non-code workload supplied all facts. The others also required a successful, nonempty lookup of the designated document. The [source check](lookup.mjs) matched tool IDs, paths and returned material against the actual file or search hits in a metered request. A correct guess or a read of another file earns no credit. Code consultation is recorded separately and does not affect the repair tests.

### Costs and decision

These are **estimates from metered usage**. Per million tokens, the discounted scenario charges $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The full-input scenario reprices the same calls at $1 for all input. It does not simulate clearing the cache. Local setup counted once over 200 uses and local tools each had zero separate provider charge. All model calls, instructions, tool continuations, failures and known charges on interrupted tasks count once. Hardware, elapsed time and grading are excluded. There was no hosted invoice.

Cost per pass divides total spend by successes. Savings equal one minus the second setup’s cost per pass divided by the first setup’s cost per pass. We pool spend and passes before dividing. Zero successes or incomplete usage leave the affected cost per pass undefined. Positive savings mean lower cost. Negative savings mean higher cost.

A workload must save at least 30% overall and in every repeat at both prices while maintaining first-pass accuracy on both the self-contained and file-dependent tasks. The stretch goal is 50%. All workloads must qualify for a client. An inconclusive comparison cannot qualify.

### Interruptions

The [first supplement](SUPPLEMENT.md) and [final addendum](FINISH.md) document the stops and recovery rules. We kept all 384 scheduled attempts. We counted a Claude Code Map + role repair and a Codex Map extraction as failures. We retained three and two metered calls respectively and did not retry either task. We cannot tell whether further calls began. Their recorded spend is a lower bound. Their tool records are unavailable.

Temporary paths changed during repeat four. The interrupted blocks also had a cache restart. All Claude Code comparisons and both Codex comparisons involving Map alone are inconclusive in repeat four and pooled. Codex Standard against Map + role still shared a path within each repeat. The first three repeats are a separate descriptive check. Excluding repeat four unbalances cold starts and setup order. Neither that subset nor any single favorable workload qualifies a change for deployment.

## Reproduce the results

From the repository root, check the frozen inputs, recompute the comparisons from the [public records](evidence.json) and run the matched subset without installing clients or a model.

```sh
node eval/agent/map/run.mjs audit
node eval/agent/map/evidence.mjs verify
node eval/agent/map/sensitivity.mjs
```

For an independent run, use a clean, trusted checkout with Node.js 24, Git, the exact clients and the local model digest in [plan.json](plan.json). Review the [client settings](client.mjs) and [fixture](../native/fixture.mjs). The mock uses the real clients with scripted local replies. Collection repeats this check before inference. The one-off recovery scripts apply only to the recorded interruptions.

```sh
node eval/agent/map/run.mjs mock
node eval/agent/map/run.mjs collect
node eval/agent/map/evidence.mjs blind
```

Give each independent reviewer one `map-review-N.local.json` in `.agent-local/trials/`. Change only `checks`, using four digits in rubric order, 1 for pass and 0 for fail. Run `node eval/agent/map/evidence.mjs replicate` to save a private `map-replication.local.json`. Keep that directory private. Public records support checking the counts, vote aggregation, costs and decisions. Independent regrading or verification of what the model read requires the private responses and tool traffic.
