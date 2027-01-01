# Does limiting selection to exact lookups save money?

[▶ Compare both clients](https://dattadhebe.github.io/ape/scope/clubs.html?play=1) · [All workloads and prices](results.md) · [168 attempts as CSV](../../../docs/scope/clubs.csv) · [Frozen plan](plan.json)

**Only Claude Code extraction met the 30% threshold. Keep the filter off.** Both clients kept every previously correct answer in these 168 local sessions. A separate French ambiguity lost context, and four missing usage records prevent a whole-run price for Claude Code. This experiment covers local Qwen3 4B Instruct in two client applications. It does not measure hosted Claude or GPT models.

### Twelve lookups repeated twice

The table counts all 24 attempts per setup, including the six questions per round that kept the full reference. Cost uses discounted cache reads. There were no retries outside each session.

| Client | First passes | Total tokens | Estimated spend | USD per success | Savings at discounted / full reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| Claude Code | 14/24 → 16/24 | 123,709 → 93,196 | $0.124446 → $0.093876 | $0.008889 → $0.005867 | 33.99% / 33.92% |
| Codex | 8/24 → 8/24 | 202,040 → 212,490 | $0.078043 → $0.078447 | $0.009755 → $0.009806 | −0.52% / −6.56% |

- **Claude Code** gained the same French lookup in both rounds. Discounted savings were 33.99% and 34.00%. Tokens fell 24.67% and estimated total spend fell 24.56%. Savings per success were larger because the filter also produced two more correct results. One new answer repeated twice is weak evidence for other requests.
- **Codex** used 171,550 tokens on the first lookup calls with filtering, down from 202,040. The fourth Spanish question then took six extra model calls across the two rounds and still failed. Those calls added 40,940 tokens. Discounted cost per success rose 12.55% in round one and fell 7.99% in round two.

### Across all 21 tasks

| Client | First passes | Tokens | Estimated USD per success | Change |
| --- | ---: | ---: | ---: | ---: |
| Codex | 11/42 → 11/42 | 521,209 → 531,511 | $0.016542 → $0.017827 | 7.76% higher |
| Claude Code | 19/42 → 21/42 | Unknown | Unknown | Inconclusive |

**Codex** passed no repairs or classifications and held at 3/6 writing tasks. Writing used the same 51,007 tokens either way, yet cost per correct response rose 30.62% at the discounted rate. Across workloads, the nine full openings after shorter requests replaced 19,240 cache reads with fresh input. [Check the sequence](https://dattadhebe.github.io/ape/scope/clubs.html#layout).

**Claude Code** held at 1/6 repairs, 0/6 classifications and 4/6 writing tasks. The third call on the Spanish repair returned malformed tool data in both setups and rounds. All four attempts failed. The [recorded subtotals](results.md#missing-charges) include the earlier calls. Restarts matched and all lookup charges are known. The separate cache check excludes interrupted blocks.

All 84 pairs matched before filtering. We recorded usage for 254 of 258 model calls. Three AI reviewers agreed on all 28 rubric decisions for seven distinct anonymized writing replies. Repeated tasks and a single local model limit how far these results generalize. See the [per-round and language breakdowns](results.md).

[Explore the missing charges](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing). Even if the missing filtered calls were free, the two missing original calls would have to average about $0.018584 each at discounted rates or $0.035123 at full rates to reach 30% pooled savings. A [12-session follow-up](../headroom/README.md) found the same error category at a different stage. It cannot supply the missing charges.

## What the filter changes

Both setups start each task in a new native CLI session with the same Git commit, three JavaScript modules, five local project tools and a [handbook](handbook.md) covering six clubs. Both project guides include the original shared rules. Neither setup adds the APE coding rule. This isolates the effect of filtering a reference, which the [transport comparison](../transit/README.md) tested alongside the coding rule.

| Setup | Files on disk | Project text sent to the local model |
| --- | --- | --- |
| Original (`baseline`) | Full guide | Project rules and all six entries |
| Lookup filter (`optimized`) | Full guide | Same text, except that qualifying lookups receive the rules and one intact entry |

The local host installs the [filter](../../../profiles/lookup-reference.mjs) in memory for each optimized session. It checks the approved guide and appendix digests. It looks for one named subject, an exact field and a constrained reply. It rejects many broader tasks and checks for phrases pointing to another entry. It has no access to expected answers, task IDs, languages or starting folders. The [bridge](transport.mjs) verifies each provider input, preserves the user’s words and checks undo after the session. Tools can still read the full guide. Selection uses no model call. Standard setup leaves it off.

## Where selection failed

An independent author supplied [12 lookups and six other requests](requests.json) plus [three repairs](repairs.json). A different author supplied [36 controls](controls.json) requiring the whole guide. The ordinary tasks favor the filter because each names a club. Each workload balances starts at the root, in the affected module and in another module. There are two lookups per club.

| Language | Lookups shortened | Other tasks kept whole | Controls kept whole |
| --- | ---: | ---: | ---: |
| English | 1/4 | 3/3 | 12/12 |
| Spanish | 2/4 | 3/3 | 12/12 |
| French | 3/4 | 3/3 | 11/12 |

The six selected entries retained the expected fields and their exceptions. Those guides contained 2,508–2,615 UTF-8 bytes each. Full guides contained 14,224. Guide bytes omit client instructions, tool results and replies. Use the token and cost tables to judge total work. The CSV column `active` marks only a dispatched request that used a shortened guide. The main comparison includes every fallback.

Control 30 asks for a registration code that could refer to either a photo walk or a rowing outing. It names only the photography club. The filter kept its entry and dropped the alternative. This failure vetoes rollout under the [frozen plan](plan.json). Controls ran without model calls and never contribute to accuracy or spend. [Try your own wording offline](../../../docs/tools.md#test-a-single-field-lookup-locally).

## How to read the evidence

- The [plan and cases](https://github.com/DattaDhebe/ape/commit/50046b45853f36dbfb0632dcda5f49814cde4957) came before the [filter and scoring freeze](https://github.com/DattaDhebe/ape/commit/3ac98dd8097cfd0b42c96df7443b0973658fd0c9). After testing delivery with inference blocked, we [pinned the harness](https://github.com/DattaDhebe/ape/commit/d43a77a94183c1f4b917271569c3c2574a5664f1). The [manifest](sources.json) fixes selection decisions, tools and source hashes. No question or threshold was revised after screening.
- The 168 sessions repeat 21 tasks twice for each client and setup. Each uses Qwen3 4B Instruct, temperature zero, a 24,576-token context, a 768-token output limit per call and at most six calls. Each 21-task block starts cold and shares one cache slot. Round one runs Codex original then filter, followed by Claude Code filter then original. Round two reverses the blocks and tasks.
- The bridge flattens tool names for Codex and pins the date. It verifies the surviving guide, restores the full text in a comparison copy and compares opening digests across setups for each client, round and task. Private openings and replies stay local.
- Each repair must change the implementation, pass two visible and eight hidden tests, preserve its input and run a passing public check after the last edit. Extraction and classification require exact answers after trimming outer whitespace. Three independent AI reviewers grade distinct anonymous writing replies. Each of four criteria needs a majority. Limits and missing completions count as failures. With no external retries, first and eventual passes coincide.
- Spend counts input, output, cache traffic, tool results and internal corrections across all attempts. Local setup over 200 uses, the adapter and local tools add zero provider charges. Illustrative USD per million tokens are $1 for fresh input, $4 for output, $1.25 for writes and $0.10 for reads. The second estimate prices reads at $1. No provider billed these runs. Estimates exclude hardware, electricity, human time, probes and grading.
- Cost per success divides all spend by correct tasks. Zero successes leave unit cost undefined. Missing charges, mismatched openings or unmatched restarts withhold affected comparisons. Savings equal one minus filtered cost per success divided by original cost per success. Each threshold requires both prices in each round and pooled, with no lost matched first passes. Overall success requires every workload in both clients.
- The [cache check](../../../docs/scope/paired-cache.mjs) compares only the first calls of the same tasks. It groups those calls by the filter’s execution order. A shortened cold start counts as shortened. The next full guide after a run of shorter ones occurs four times in round one and five in round two per client. These charges already count in the main results.

## Verify the public results

Use a checkout with Node.js 22 or 24. No credentials, model or trial logs are needed.

```sh
node eval/agent/clubs/screen.mjs
node eval/agent/clubs/run.mjs --verify
node eval/agent/clubs/report.mjs --check
node --test test/lookup-reference.test.mjs test/lookup-check.test.mjs test/paired-score.test.mjs test/paired-cache.test.mjs test/clubs-panel.test.mjs test/clubs-evidence.test.mjs
```

The public export supports recalculating usage, votes, grades and prices from the recorded outcomes. It omits private model replies, so a content regrade requires an independent collection.

## Collect an independent run

Use a separate Windows checkout with Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.26 and the model digest in [plan.json](plan.json). Put the matching Codex and Ollama binaries on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable and `OLLAMA_MODELS` to the local model directory. Allow loopback and isolated project edits. Use only the reviewed synthetic test project.

```sh
node eval/agent/clubs/run.mjs --probe
node eval/agent/clubs/run.mjs --collect
node eval/agent/clubs/review.mjs --blind
```

The collector repeats the practice probes before dispatch. A completed block can be skipped. A partial block cannot be replayed as a clean comparison. Preserve all incurred charges. Keep `.agent-local/trials/` private. Have three independent reviewers read `clubs-review.json` and each supply one of `clubs-votes-1.json`, `clubs-votes-2.json` and `clubs-votes-3.json`. Each file maps every anonymous reply ID to four bits in rubric order, using one for a met criterion.

```sh
node eval/agent/clubs/review.mjs --grade
node eval/agent/clubs/report.mjs --local
node eval/agent/clubs/report.mjs --check
```

The local report command writes the four sanitized artifacts in that checkout. Keep private prompts, project paths, tool output, model replies and raw logs out of Git.
