# Can a shared opening cut the cost of a correct answer?

**Keep standard behavior in both clients.** On 16 synthetic tasks repeated twice, estimated cost per success fell **37.5% for Codex** and **59.6% for Claude Code**. Codex lost three previously correct results, including both attempts at a Spanish repair. Claude Code lost one writing result. The selector also activated on 14 of 36 requests that required it to abstain.

[Explore the 128 calls](https://dattadhebe.github.io/ape/tail/) · [Selection errors](selection.md) · [Frozen plan](plan.json) · [Public measurements](evidence.json)

| Client | First and final accuracy | Fewer tokens | Lower estimated spend | Lower estimated cost per success |
| --- | ---: | ---: | ---: | ---: |
| Codex | 6/32 → 8/32 | 39.5% | 16.6% | 37.5% |
| Claude Code | 7/32 → 12/32 | 31.5% | 30.8% | 59.6% |

Each attempt used exactly one local model call. There were no retries, delivery edits or missing charges. The figures use example token prices. Ollama issued no provider bill.

## What changed

The [previous study](../validated/README.md) used a different role for each selected task type. Codex used fewer tokens and spent an estimated 8.8% more as cache reads fell. That selector missed every repair. Here the [experimental profile](../../../profiles/tail.mjs) uses one short read-only role across selected tasks and adds a fixed task-specific reminder in a separate text block after the original request. Unselected requests keep the standard role. The comparison measures the combined effect of role replacement, reminder and selection.

The [selector](../../../docs/tail/check.js) chose the right reminder for **10 of 16** new requests and skipped six. It selected all four repairs, three extractions, two classifications and one writing request. All 16 ran in both arms. On [36 independent controls](controls.json), selection alone triggered 14 times, including on missing information, conflicting constraints and work requiring files. No model ran on these controls. See the [full error list](selection.md).

## Results by task

Arrows show **standard → trial**. Each pair matches a client, request and round. **Selected** counts pairs that received a shorter role in the trial. **Passes** counts correct first and final answers in each arm. **Gained / lost** counts pairs where only the trial or only the standard answer passed. **Saved** gives the reduction in estimated cost per success at discounted cache prices. **Full** prices all input equally. Negative savings indicate a cost increase. A dash marks an undefined cost or comparison because one arm had no passes. Percentages use unrounded costs.

| Client | Group | Selected / pairs | Passes | Gained / lost | Total tokens | USD per pass | Saved | Full |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Code | 8/8 | 2 → 0 | 0 / 2 | 45,617 → 17,042 | $0.0078091 → — | — | — |
| Codex | Extraction | 6/8 | 2 → 2 | 0 / 0 | 44,490 → 23,586 | $0.0034974 → $0.0049119 | -40.4% | 46.0% |
| Codex | Classification | 4/8 | 2 → 3 | 2 / 1 | 44,555 → 30,401 | $0.0061951 → $0.0039746 | 35.8% | 54.7% |
| Codex | Writing | 2/8 | 0 → 3 | 3 / 0 | 44,049 → 37,103 | — → $0.0021433 | — | — |
| Codex | All | 20/32 | 6 → 8 | 5 / 3 | 178,711 → 108,132 | $0.0070017 → $0.0043781 | 37.5% | 54.5% |
| Claude Code | Code | 8/8 | 0 → 2 | 2 / 0 | 14,714 → 7,750 | — → $0.0046235 | — | — |
| Claude Code | Extraction | 6/8 | 4 → 4 | 0 / 0 | 14,370 → 9,036 | $0.0038195 → $0.0024770 | 35.1% | 34.8% |
| Claude Code | Classification | 4/8 | 0 → 3 | 3 / 0 | 14,810 → 10,726 | — → $0.0039226 | — | — |
| Claude Code | Writing | 2/8 | 3 → 3 | 1 / 1 | 13,912 → 12,096 | $0.0050717 → $0.0044224 | 12.8% | 12.7% |
| Claude Code | All | 20/32 | 7 → 12 | 6 / 1 | 57,806 → 39,608 | $0.0091235 → $0.0036825 | 59.6% | 59.5% |

- **Code.** Both clients changed outcomes on `code-02`, the Spanish tile-ordering task. Codex lost both passes and Claude Code gained both. Neither solved the other three repairs. The tests cover a supplied function in a read-only request. No agent edited a repository.
- **Extraction.** Every paired grade stayed the same. Claude Code saved 35.1% per pass in each round at discounted prices. Codex saved 28.3% in round one and spent 109.2% more per pass in round two.
- **Classification.** Both agents gained `classification-04` twice. On the unchanged `classification-01`, Codex lost a pass and Claude Code gained one in round one.
- **Writing.** All changes in grades occurred on requests that kept the standard role. Codex gained `writing-04` twice and `writing-03` in round two. Claude Code gained `writing-03` in round one and lost `writing-01` in round two. Its estimated cost per pass fell 55.9% in the first round and rose 72.3% in the second.

### Variation across rounds

| Client | Group | Selected / pairs | Passes | Gained / lost | Total tokens | USD per pass | Saved | Full |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Round 1 | 10/16 | 3 → 3 | 2 / 2 | 89,290 → 54,041 | $0.0069143 → $0.0058042 | 16.1% | 39.3% |
| Codex | Round 2 | 10/16 | 3 → 5 | 3 / 1 | 89,421 → 54,091 | $0.0070890 → $0.0035225 | 50.3% | 63.7% |
| Claude Code | Round 1 | 10/16 | 3 → 7 | 4 / 0 | 28,988 → 19,819 | $0.0107574 → $0.0031650 | 70.6% | 70.5% |
| Claude Code | Round 2 | 10/16 | 4 → 5 | 2 / 1 | 28,818 → 19,789 | $0.0078980 → $0.0044070 | 44.2% | 44.0% |

Codex fell below 30% in round one with discounted reads. Claude Code exceeded 30% overall in each round at both prices, with a lost pass in round two. Only Claude Code extraction cleared the workload-level numerical checks in both rounds and pooled. The selector failed the independent control requirement.

### Language breakdown

| Client | Group | Selected / pairs | Passes | Gained / lost | Total tokens | USD per pass | Saved | Full |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | English | 8/16 | 2 → 5 | 4 / 1 | 89,241 → 60,557 | $0.0131382 → $0.0047295 | 64.0% | 73.3% |
| Codex | Spanish | 8/8 | 2 → 0 | 0 / 2 | 44,489 → 16,504 | $0.0036634 → — | — | — |
| Codex | French | 4/8 | 2 → 3 | 1 / 0 | 44,981 → 31,071 | $0.0042034 → $0.0023836 | 43.3% | 53.1% |
| Claude Code | English | 8/16 | 5 → 7 | 3 / 1 | 28,365 → 21,002 | $0.0061481 → $0.0032184 | 47.7% | 47.5% |
| Claude Code | Spanish | 8/8 | 0 → 2 | 2 / 0 | 14,532 → 7,217 | — → $0.0041326 | — | — |
| Claude Code | French | 4/8 | 2 → 3 | 1 / 0 | 14,909 → 11,389 | $0.0084371 → $0.0044654 | 47.1% | 46.9% |

The [English set](en.json) contains eight requests. The [multilingual set](multi.json) contains four in Spanish and four in French. Each language includes all four task types. The same requests recur in round two. Different languages involve different tasks and selection rates, so this trial cannot isolate the effect of language.

## Spending and cache history

Prices are USD per million tokens. Fresh input costs $1, cache reads $0.10, cache writes $1.25 and output $4. Full pricing charges $1 for every input token. Both clients recorded zero cache writes. Every attempt, including every failure, contributes to spend. Setup once per 200 uses and local checks add zero provider fees. Estimates exclude hardware, electricity, labor and grading. Cost per success divides spend by final passes. Savings equal one minus the ratio of trial to standard cost per success.

| Client | Role policy | Fresh input | Cache reads | Output | Estimated spend | Full spend | Full USD per pass |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Standard | 15,784 | 160,380 | 2,547 | $0.0420100 | $0.1863520 | $0.0310587 |
| Codex | Trial | 19,908 | 86,610 | 1,614 | $0.0350250 | $0.1129740 | $0.0141218 |
| Claude Code | Standard | 54,952 | 642 | 2,212 | $0.0638642 | $0.0644420 | $0.0092060 |
| Claude Code | Trial | 37,246 | 642 | 1,720 | $0.0441902 | $0.0447680 | $0.0037307 |

### What happened when the role changed?

The rows below group matched calls by the **trial** sequence, including the previous role. The standard arm always used its original role. Each block began cold and changed role eight times during the trial. Both arms used the same request order and one warm inference slot per block.

| Client | Sequence | Pairs | Fresh input | Cache reads | Estimated spend |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | cold | 2 | 11,014 → 4,047 | 0 → 0 | $0.0117900 → $0.0042950 |
| Codex | short to short | 10 | 1,741 → 1,962 | 53,460 → 18,410 | $0.0093390 → $0.0056270 |
| Codex | standard to short | 8 | 1,523 → 1,713 | 42,768 → 14,728 | $0.0102998 → $0.0045618 |
| Codex | short to standard | 8 | 981 → 11,661 | 42,768 → 32,088 | $0.0068898 → $0.0166818 |
| Codex | standard to standard | 4 | 525 → 525 | 21,384 → 21,384 | $0.0036914 → $0.0038594 |
| Claude Code | cold | 2 | 3,477 → 1,704 | 0 → 0 | $0.0040930 → $0.0019520 |
| Claude Code | short to short | 10 | 17,310 → 8,451 | 216 → 216 | $0.0203516 → $0.0104726 |
| Claude Code | standard to short | 8 | 13,976 → 6,902 | 171 → 171 | $0.0159251 → $0.0084671 |
| Claude Code | short to standard | 8 | 13,437 → 13,437 | 171 → 171 | $0.0156821 → $0.0154021 |
| Claude Code | standard to standard | 4 | 6,752 → 6,752 | 84 → 84 | $0.0078124 → $0.0078964 |

On the first return to the standard role in each Codex round, cache reads fell from 5,346 to 6 for the matched request. That added 5,340 fresh input tokens on `classification-01` in round one and on `extraction-04` in round two. The other six returns retained 5,346 reads each. Claude Code reported 642 cached tokens in each arm. The observed charges depend on request order and client behavior. These counts do not establish how another provider would cache the same text.

Among the 20 selected pairs per client, Codex passed 4 → 4 and Claude Code passed 4 → 8. Across the 12 unchanged pairs, they passed 2 → 4 and 3 → 4. Unchanged requests can receive different answers across runs and different charges after earlier role changes. Crediting every gain to the reminder would overstate the evidence.

## Sensitivity to a single request

For each row, omit that task from both arms and both rounds, leaving 30 pairs per client. Recalculate savings per success using the remaining recorded charges. This arithmetic keeps the cache history of the original run. A newly ordered run could have different costs. These ranges describe this sample only.

- Codex savings ranged from **6.5% to 59.6%** with discounted reads and **37.5% to 68.9%** at full price.
- Claude Code savings ranged from **50.0% to 66.3%** with discounted reads and **49.8% to 66.2%** at full price.
- Removing the same sandcastle classification, `classification-04`, produced the lowest savings for both agents at both prices.

<details>
<summary>All 16 omissions</summary>

| Request omitted | Codex saved | Codex full | Claude Code saved | Claude Code full |
| --- | ---: | ---: | ---: | ---: |
| code-01 | 31.4% | 53.4% | 59.1% | 58.9% |
| extraction-01 | 36.8% | 53.5% | 64.9% | 64.8% |
| classification-01 | 59.6% | 66.8% | 57.0% | 56.8% |
| writing-01 | 38.2% | 56.5% | 66.3% | 66.1% |
| extraction-02 | 36.8% | 53.5% | 59.0% | 58.9% |
| classification-02 | 36.6% | 53.4% | 58.2% | 58.0% |
| writing-02 | 36.6% | 53.4% | 59.1% | 58.9% |
| code-02 | 57.5% | 68.9% | 51.3% | 51.1% |
| classification-03 | 38.3% | 56.6% | 61.2% | 61.0% |
| writing-03 | 29.3% | 50.3% | 57.2% | 57.0% |
| code-03 | 37.0% | 53.6% | 59.2% | 59.1% |
| extraction-03 | 43.8% | 58.6% | 64.9% | 64.8% |
| writing-04 | 17.4% | 41.9% | 66.3% | 66.2% |
| code-04 | 32.6% | 52.8% | 59.1% | 58.9% |
| extraction-04 | 46.9% | 56.4% | 60.8% | 60.6% |
| classification-04 | 6.5% | 37.5% | 50.0% | 49.8% |

</details>

## Design and verification

The [initial freeze](https://github.com/DattaDhebe/ape/commit/af820648ff39d95059f85e80c6ce1a466350abbe) preceded scoring. A [counter-only correction](https://github.com/DattaDhebe/ape/commit/971db5c05e0f05913bb0317484d226d4b9bf6f11) preceded inference. The resulting [plan](plan.json) has SHA-256 digest `02e041337fd638713fd4ffc7c5afd75342ea7ec2eef992f60257bbf0fa28b313` with LF line endings. Two independent authors supplied tasks and another supplied controls. The earlier [validated](../validated/README.md) and [intent-check](../intent-check/README.md) cases served as development data.

The [runner](run.mjs) used Codex CLI 0.177.4 and Claude Code 2.1.351 through the isolated read-only launcher with local `qwen3:4b-instruct` on Ollama 0.40.22. Both arms used the same model digest, 12,288-token context, launcher tools, reasoning settings and native generation defaults. A disposable Git root received `setup --agent all --yes --verify`. Every turn started with a new empty client home at the same path. Eight blocks of 16 calls each started with a cold server and no warmup. Round two reversed agent, arm and task order.

The [opening check](probe.mjs) verified the installed guides, setup receipt, original role and paired requests through the [setup matcher](../../../profiles/project-answer.mjs) and [request fingerprint](../../../profiles/remember.mjs). Pairing ignores recognized per-launch identifiers. The audit restored the original role and removed exactly the added reminder on a copy, then compared the entire packet with the original. The [transport](../route/native.mjs) records a guide digest only when the original request is the final user block. Selected calls end in the reminder, so this field is null. The guide is checked before the change and retained in the packet. The [Codex adapter](../../../profiles/ollama.mjs) joins the three developer parts and preserves the user blocks. Claude Code receives the new block in its native layout.

The [grader](score.mjs) requires a bare JavaScript `solve` passing eight executable cases with inputs preserved. Each starting implementation fails and its reference passes. Extraction requires one object with exact keys, types and values and no duplicate keys. Classification requires the exact label after trimming outer whitespace. Writing requires an inclusive word range and a majority on every one of four criteria from three blinded AI reviewers. Identical drafts for the same request share a review. Reviewers disagreed on one criterion for one of 29 distinct drafts. AI review can miss mistakes.

The release rule requires at least 30% savings per success, with 50% as the stretch goal, at both prices for each workload and client in each round and pooled. It requires complete metering, a selection in every workload each round, no lost matched passes, no wrong topic and no control activation. Both clients failed.

### Separate two-block diagnostic

The [transport diagnostic](parts.mjs) made four additional synthetic local calls outside the trial. Each client received a random number in the original request. A second random number appeared only in the appended block of the second call. Each client returned the first value both times, used zero when the second value was absent and returned the correct second value when present. These [receipts](parts.json) provide evidence that both blocks can reach this model through each adapter. They cannot establish how the model used the reminders on the study tasks.

| Client | Correct | Fresh input | Cache reads | Output | Total tokens | Estimated spend | Full spend |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 2/2 | 1,940 | 1,918 | 45 | 3,903 | $0.0023118 | $0.0040380 |
| Claude Code | 2/2 | 1,003 | 513 | 49 | 1,565 | $0.0012503 | $0.0017120 |

## Unchanged code

**Ten of 16 experimental repair replies repeated the broken function verbatim.** Six came from Codex and four from Claude Code. This included both Spanish repairs that Codex had solved with standard instructions. We added a separate [local comparison](../../../docs/tail/unchanged.js) to tracked sessions and [the browser](https://dattadhebe.github.io/ape/tail/#unchanged). It reports a text match to the user without changing the answer, launching a retry or assigning a grade.

After grading, we [replayed the check](unchanged.mjs) on all 256 original deliveries in this trial and the [previous trial](../validated/README.md). The following counts are descriptive. We developed the check after seeing the failures.

| Study | Client | Flagged failures with standard role | Flagged failures in experiment |
| --- | --- | ---: | ---: |
| Previous | Codex | 0/7 | 0/8 |
| Previous | Claude Code | 1/6 | 1/6 |
| Shared opening | Codex | 0/6 | 6/8 |
| Shared opening | Claude Code | 6/8 | 4/6 |

The check flagged 18 of 55 failed repairs, zero of nine passing repairs and zero of 192 other replies. It missed 37 failed repairs. These examples only used JavaScript. A notice can be expected on a deliberate copy. This replay cost no additional model calls and establishes no improvement in accuracy or spending.

Run `node eval/agent/tail/unchanged.mjs verify` to join the [anonymous match IDs](unchanged.json) to the two published studies. Recomputing matches with `replay` requires both private ledgers. Neither the diagnostic nor the notice changes any benchmark grade. [Usage and limits](../../../examples/savings.md#unchanged-code).

## Reproduce from the repository root

Use Node.js 24.22.3 for the frozen environment. The offline checks verify source hashes, reference repairs, all 64 public pairs, selections, writing votes, prices and decisions. Exact-answer regrading and original charge verification require the private ledger. The last command regenerates the public demo data.

```sh
node eval/agent/tail/run.mjs audit
node eval/agent/tail/run.mjs verify
node --test test/tail-profile.test.mjs test/tail-evidence.test.mjs test/tail-demo.test.mjs
node scripts/export-tail.mjs
```

Expect `false` for both clients. For an independent collection, use a fresh checkout, the pinned clients, Git, Ollama and the matching local model. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. The `mock` command checks fresh native openings against a local stub. The `collect` command repeats the check and runs the study. Preserve incomplete ledgers. Only complete matched block pairs can resume.

```sh
node eval/agent/tail/run.mjs mock
node eval/agent/tail/run.mjs collect
node eval/agent/tail/run.mjs blind
```

Give each reviewer one private form. Fill only `checks` with four binary digits in rubric order. In the collection checkout, `node eval/agent/tail/run.mjs record` writes anonymized `evidence.json` only if that output path is unused. Run `node eval/agent/tail/run.mjs replay` with the corresponding private records and votes to compare every charge and grade with the public file. Regenerate the demo after verifying the evidence. Keep logs, drafts and review forms local. To repeat the separate diagnostic with fresh random values, run `node eval/agent/tail/parts.mjs`.
