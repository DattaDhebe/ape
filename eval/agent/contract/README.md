# Does one task hint lower the cost of a correct result?

[Explore both clients and change prices](https://dattadhebe.github.io/ape/reporter/?study=contract#tasks) · [Frozen plan](plan.json) · [Interruption record](supplement.md) · [Anonymous ledger](evidence.json)

**Keep the standard role.** Neither client met the [30% target](../../../GOAL.md). The selector chose 7 of 24 projects and gave each the right type of hint. It also changed 1 of 40 separate requests that should have stayed unchanged. That alone prevents automatic use.

- **Codex** achieved the same first passes on exactly the same tasks in both setups. Classification cost 12.3% less per correct answer at discounted cache rates, with only 2/12 correct. Extraction cost 2.5% more despite a shorter opening request.
- **Claude Code** kept 8/12 extraction passes and lost one classification pass. Its first repeat and pooled results are **inconclusive** after a process interruption. In the uninterrupted second repeat, extraction and classification saved 14.5% and 12.9% respectively at discounted rates.
- **Repairs** had no correct completions in either client. Five saved solutions passed the two public tests and failed hidden tests. Codex used 59 → 78 calls on repairs, with 1 → 5 attempts reaching the eight-call limit. Claude Code used at least 78 → 84 calls.
- **Writing** never activated the selector. All three blinded reviewers agreed on all four criteria for each of 30 distinct responses. No cost or quality difference in this workload demonstrates a hint’s effect.

## Results including every attempt

Arrows go from Standard to Selector. The 192 attempts include 553 metered calls, one interrupted attempt with incomplete cost and four supplemental observations. Each row compares 12 attempts per setup. The dollar amounts are estimates with discounted cache reads. Negative savings mean higher cost. The last column reprices those same calls with full-price input. All pooled Claude Code rows are descriptive only.

| Agent | Workload | Attempts each | First and eventual passes | USD per success | Savings | Full price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 12 | 0 → 0 | undefined → undefined | undefined | undefined |
| Codex | extraction | 12 | 7 → 7 | $0.004198 → $0.004302 | −2.5% | 21.8% |
| Codex | classification | 12 | 2 → 2 | $0.013901 → $0.012186 | 12.3% | 16.9% |
| Codex | writing | 12 | 2 → 2 | $0.015905 → $0.016782 | −5.5% | −9.2% |
| Claude Code | repairs | 12 | 0 → 0 | undefined → undefined | undefined | undefined |
| Claude Code | extraction | 12 | 8 → 8 | $0.003858 → $0.003299 | 14.5% | 23.1% |
| Claude Code | classification | 12 | 6 → 5 | $0.005286 → $0.005615 | −6.2% | −7.3% |
| Claude Code | writing | 12 | 5 → 5 | $0.007229 → $0.007227 | 0.0% | 0.0% |

### Variation between repeats

Each repeat had six attempts per setup and workload. Each pair of percentages gives savings with discounted reads followed by full-price input. Codex extraction exceeded 30% only in the first repeat at full price. The first Claude Code repeat includes [supplemental observations](supplement.md).

| Agent | Workload | Repeat 1 passes | Savings | Repeat 2 passes | Savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 0 → 0 | undefined / undefined | 0 → 0 | undefined / undefined |
| Codex | extraction | 3 → 3 | 13.1% / 31.2% | 4 → 4 | −18.0% / 12.5% |
| Codex | classification | 1 → 1 | −4.6% / 16.9% | 1 → 1 | 29.4% / 17.0% |
| Codex | writing | 1 → 1 | −11.3% / −18.4% | 1 → 1 | 0.1% / 0.0% |
| Claude Code | repairs | 0 → 0 | undefined / undefined | 0 → 0 | undefined / undefined |
| Claude Code | extraction | 4 → 4 | 14.5% / 23.1% | 4 → 4 | 14.5% / 23.2% |
| Claude Code | classification | 3 → 2 | −34.9% / −35.6% | 3 → 3 | 12.9% / 11.6% |
| Claude Code | writing | 3 → 3 | 0.0% / 0.0% | 2 → 2 | 0.0% / 0.0% |

### Where the cost changed

We grouped both setups by which tasks Selector chose. The selected group includes three repairs, two extractions and two classifications per repeat. Each column shows paired counts or known spend across both repeats. The Claude Code Standard repair cost is a minimum. Its first repeat and pooled comparisons are inconclusive.

| Agent | Workload | Selected passes | Selected spend | Unchanged passes | Unchanged spend |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 0/6 → 0/6 | $0.036932 → $0.064497 | 0/6 → 0/6 | $0.054750 → $0.063380 |
| Codex | extraction | 4/4 → 4/4 | $0.013606 → $0.008030 | 3/8 → 3/8 | $0.015781 → $0.022083 |
| Codex | classification | 2/4 → 2/4 | $0.010971 → $0.007548 | 0/8 → 0/8 | $0.016831 → $0.016823 |
| Codex | writing | none | $0.000000 → $0.000000 | 2/12 → 2/12 | $0.031809 → $0.033564 |
| Claude Code | repairs | 0/6 → 0/6 | $0.085362 → $0.053551 | 0/6 → 0/6 | $0.078815 → $0.090725 |
| Claude Code | extraction | 4/4 → 4/4 | $0.012368 → $0.007910 | 4/8 → 4/8 | $0.018496 → $0.018481 |
| Claude Code | classification | 2/4 → 2/4 | $0.011241 → $0.007165 | 4/8 → 3/8 | $0.020474 → $0.020908 |
| Claude Code | writing | none | $0.000000 → $0.000000 | 5/12 → 5/12 | $0.036144 → $0.036136 |

**Codex extraction shows why opening token counts can mislead.** The four selected attempts passed in both setups. Their estimated spend fell by $0.005576. The other eight attempts cost $0.006302 more, enough to erase that reduction. Across all twelve, opening input fell from 63,860 to 50,068 tokens, but cache reads on those openings fell from 52,540 to 34,777. A shorter request can still require more fresh input. In Claude Code classification the lost pass was on an unchanged file-dependent request in the interrupted repeat. Differences on unchanged tasks cannot establish a direct effect of a hint.

**What was the most this selector could have saved?** If the four selected Codex extractions became free and correct and everything else stayed at Standard levels, cost per success would fall at most 46.3%. The 50% stretch goal is out of reach under those assumptions. The same calculation gives 0% for writing. These are hypothetical limits. The [calculator](https://dattadhebe.github.io/ape/compare/#coverage) accepts totals from any agent.

## How the experiment worked

We [froze the projects and decision rules](https://github.com/DattaDhebe/ape/tree/f79c8139f667c2daad07c4304509d868a33785ac/eval/agent/contract) before inference. Each setup handled the same 24 independent synthetic projects twice in each client. Every attempt used a fresh session and a clean project. No prompts were tuned on these cases.

- **Standard** kept the built-in role, user request and project guidance.
- **Selector** ran [projectTurn](../../../profiles/project-turn.mjs) locally on the ordinary request. When it recognized a single task, a trusted test host used a shorter role and appended one relevant hint to a temporary copy of the project guidance. On every other request the host used Standard. The selector made no model calls, changed no user text and ran no tools.
- Both setups had the same five local tools, permissions, model settings and full test reports. The harness checked the stock role, tool definitions and initial input outside planned changes. Claude Code omits a clean Git status block with a custom role. The harness validated that difference. All actual input counted, including roles, tools and tool results. We cannot isolate the role’s effect from the hint or changed cache history.
- Only an approved disposable host with the known tools and no custom role can use the experiment. Discard the temporary guide and launch with the original role to undo it. The normal installer leaves client roles untouched.

Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct on Ollama 0.40.22 with Node 24.22.3. Temperature was zero with a 24,576-token context and up to 2,048 output tokens per call. We balanced setup order and reversed task order on repeat two. A cold single-slot server started every six sessions without a warmup call. Each workload opened one segment per block. Later tasks shared that segment’s cache.

### Interruption in the first Claude Code repeat

The original process stopped during the 92nd attempt, a Standard repair. Five calls were recorded before the missing final result. We kept all five charges, counted a failed repair, left its full cost unknown and never retried it. The missing final record cannot tell us whether another call reached the model.

The [supplement](supplement.md) used a separate copy of the original ledgers. The four unstarted Standard requests ran with a new cache after a startup timeout before inference. A fresh local check compared each initial input to a Selector preflight without inference. These checks cannot recover the original four fingerprints. **All Claude Code first-repeat and pooled results are inconclusive.** The combined ledger has 192 attempts, including the interruption and the four supplemental requests. Both Codex repeats and the second Claude Code repeat compared all 24 pairs of actual inputs.

### Scoring

Each attempt allowed up to eight calls, including internal corrections. There was no external retry. First-pass and eventual accuracy are identical. A pass required complete delivery and the following checks.

- **Repairs** had to preserve inputs, pass two public and eight hidden tests and deliver a passing report after the last save. Three projects also required a failing check before the first save. Execution order counts even when several results arrived together. Ambiguous report delivery earned no credit. Three requests named the file.
- **Extraction, classification and writing** each had three self-contained requests, two requiring a document and one requiring test results. A required source had to reach a metered follow-up through a matching read, search or test report. A failing test report could be valid evidence. Extraction required exact parsed JSON fields, types and values. Classification required the exact label after trimming whitespace. Writing needed a majority of three independent, blinded AI reviewers on each of four criteria.

### Prices and decision

Each million fresh input, cache read, cache write and output tokens cost an illustrative $1, $0.10, $1.25 and $4 respectively. Full input pricing uses $1 for all input on the same calls. Setup once over 200 uses and local tools cost zero provider dollars. Ollama issued no bill. Hardware, energy and offline grading are excluded.

Cost per success divides spend across all attempts, including failures, by correct completions. Savings equal one minus Selector cost per success divided by Standard cost per success. Missing usage or zero passes leave the affected cost per success undefined. A response past 240 seconds fails even if the meter later recovers usage.

Each workload must save at least 30% in each repeat and pooled at both prices, with 50% as the stretch goal. First passes must hold overall and within each requirement group. The number of working repairs must hold. All hints must match the workload. Automatic activation also requires both clients to qualify and all 40 independent controls to remain unchanged.

## Reproduce

Verify the [public ledger](evidence.json), recompute the secondary breakdown and rebuild the demo without running a model.

```sh
node eval/agent/contract/run.mjs audit
node eval/agent/contract/evidence.mjs verify
node eval/agent/contract/effects.mjs
node scripts/export-contract.mjs
node --test test/contract-*.test.mjs
```

For a fresh comparison, install the versions and model digest in the [plan](plan.json) and use the supplied synthetic fixtures with Git in a clean checkout. Set `APE_CLAUDE_BIN` if needed. Use a new private trial directory. Collection can resume only after a matched pair of complete blocks. The historical supplement applies only to the interrupted observation.

```sh
node eval/agent/contract/run.mjs mock
node eval/agent/contract/run.mjs collect
node eval/agent/contract/evidence.mjs blind
```

Assign each `contract-review-N.local.json` under `.agent-local/trials/` to a separate reviewer. Change only `checks` to four binary digits in rubric order. Then run `node eval/agent/contract/evidence.mjs replicate` to produce a private replay. Keep prompts, responses, forms and logs local. The public ledger contains synthetic IDs, measurements, flags, votes and grades.
