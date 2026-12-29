# What other agent optimizers actually measured

Updated 29 December 2026. Use these studies to choose experiments. Models, workloads, prices, success criteria and reuse differ. None establishes a saving for [this project](README.md).

## Which tools should APE use?

APE now includes two independent, offline integrations. [Acorn](https://github.com/acornjs/acorn) parses a small JavaScript function to find edits worth testing on copies. The [repair experiment](patch-search/README.md) checks those edits on cases the search cannot see. The [TokenTrial reader](../../integrations/tokentrial/README.md) recalculates cost per solved task from published summaries while keeping each tool's matched control. Neither changes a user's installed agent.

We used the reader on both [Haiku](https://github.com/bishtashish708/tokentrial/blob/3ae22864e90e5444940a9bf2bde29f9ba9427e29/results/v0.3-haiku/summary.json) and [Sonnet](https://github.com/bishtashish708/tokentrial/blob/3ae22864e90e5444940a9bf2bde29f9ba9427e29/results/v0.3-sonnet/summary.json) summaries from [TokenTrial v0.3](https://github.com/bishtashish708/tokentrial/blob/3ae22864e90e5444940a9bf2bde29f9ba9427e29/results/v0.3/FINDINGS.md). Those summaries cover 1,188 runs across all arms, including controls and older versions. The table selects the newer versions and converts changes in API-equivalent cost per solve to savings. Positive means less expensive. The range is the study's 95% bootstrap interval.

| Tool | Reference | Haiku 5.5 solves | Savings and range | Sonnet 5.5 solves | Savings and range |
|---|---|---:|---:|---:|---:|
| RTK 1.2.0 | Baseline | 90 → 90 of 90 | −4.57% (−18.02 to 6.31%) | 53 → 53 of 54 | −4.66% (−21.15 to 7.88%) |
| Caveman 4.1.0 | Empty hook | 89 → 90 of 90 | 7.89% (−5.47 to 18.83%) | 53 → 52 of 54 | −25.17% (−43.70 to −12.40%) |
| Headroom 0.42.0 | Pass-through proxy | 90 → 89 of 90 | 5.97% (−8.35 to 18.63%) | 54 → 54 of 54 | 1.65% (−7.45 to 9.09%) |

No interval supports 30% savings here. The [earlier RTK 1.1.0 test](https://github.com/rtk-ai/rtk/issues/5087) reported 36% higher cost per solve on a different mix. On the larger set the difference was smaller and inconclusive. The Haiku trial also changed Claude Code versions mid-run. Equal totals can hide losses. RTK 1.2.0 and baseline both solved 53 Sonnet runs, but one project's solve count fell.

[Parsec's scoring option](https://github.com/daseinlabs/parsec#what-parsec-sends) can send text to a scoring service. The project describes self-hosting as an alternative. Keep scoring services outside the default local path. [TokenEconomizer](https://github.com/microsoft/TokenEconomizer) is a candidate for a separate comparison of repository learning and repeated-error handling. Its judge calls and context changes need their own cost records. No global hooks, external scoring service or paid model were enabled in this review.

## Cost per solved coding task

The [Dasein leaderboard](https://github.com/daseinlabs/code-compression-bench#leaderboard) reports 100 SWE-bench Verified issues with headless Claude Code and Sonnet 4.6. The [method](https://github.com/daseinlabs/code-compression-bench#method) uses official Docker tests and estimates cost from observed usage including cache reads, writes and subagent calls.

| Setup | Solved | Estimated cost per solve | Change |
| --- | ---: | ---: | ---: |
| Standard | 57/100 | $2.58 | — |
| Parsec | 62/100 | $1.45 | −44% |
| Caveman | 58/100 | $2.05 | −21% |
| RTK | 54/100 | $3.07 | +19% |

Parsec cleared the numerical target **in that comparison**. Dasein sponsored and ran the benchmark. The July comparison records only the latest complete run for each setup and omits the CLI version. The table cannot establish repeatability.

A [separate Claude Code experiment, Table 10](https://arxiv.org/pdf/2607.12161#page=15), compared 712 executions per setup across 103 tasks, seven repositories and three models. Its baseline passed 685/712. Repeated executions of the same task contribute to those counts.

| Tool | Passes | Billed cost per success relative to baseline | 95% interval |
| --- | ---: | ---: | ---: |
| RTK 0.44.1 | 686/712 | 0.968× | 0.937–1.004× |
| Experimental RTK-ML | 694/712 | 1.051× | 1.006–1.100× |
| Headroom 0.27.0 | 696/712 | 1.464× | 1.397–1.531× |

RTK's interval includes no change. RTK-ML removed [38.4% of estimated raw tool-output tokens](https://arxiv.org/pdf/2607.12161#page=13) while billed cost per success rose 5.1%. A shorter tool response alone tells us little about later model calls or cache costs.

## Cost per attempt and first-pass accuracy

[TokenEconomizer](https://github.com/microsoft/TokenEconomizer) learns repository hints, prunes tools and intervenes when work repeats. The [paper, Table 1](https://arxiv.org/pdf/2610.22732#page=8), evaluates 277 SWE-Bench issues in six repositories with three seeds. Mean cost includes cached input and the controller's own calls. The authors report **cost per attempted task**. The table describes their tested configurations. Plugin defaults can differ.

| Client and model | Change in mean cost | Pass@1 |
| --- | ---: | ---: |
| Codex · GPT-5.6 Sol | −26.1% | 80.1% → 81.7% |
| Claude Code · Sonnet 5 | −23.6% | 74.7% → 76.0% |
| Claude Code · Opus 4.8 | −30.9% | 74.0% → 73.0% |
| Claude Code · Opus 4.8 with RTK added | −33.2% | 74.0% → 74.8% |

Opus alone would fail our accuracy requirement. To test this approach here, separate repository learning from repeated-failure detection, count each extra call and check for losses in every repeat. The local read-only benchmark cannot evaluate tool pruning.

## Prompt tuning and reuse

[CROP, Table 3](https://aclanthology.org/2026.aacl-long.45.pdf#page=8), compares shorter reasoning prompts with chain-of-thought on GSM8K math problems. With Gemini 2.0 Flash and Gemini 3.1 as optimizer, mean output fell from 198.4 to 50.0 tokens and accuracy fell from 95.3% to 93.4%. With Qwen2.5 7B and DeepSeek as optimizer, output fell from 123.4 to 21.3 tokens and accuracy rose from 90.2% to 91.1%.

The authors' [Gemini estimate, Table 8](https://aclanthology.org/2026.aacl-long.45.pdf#page=18), puts tuning at $2.18 and output savings at $0.00006 per query. At our 200-task volume that would save $0.012 in output, leaving about $2.17 of tuning cost unrecovered, even before accounting for mistakes. This is why a prompt revision needs a declared reuse volume and a fresh accuracy check.
