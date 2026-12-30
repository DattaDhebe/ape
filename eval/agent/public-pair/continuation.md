# The interruption in Claude Code round one

The [original collector](https://github.com/DattaDhebe/ape/blob/6ffaf2ce6fc9183c425b5327de87feed2036593b/eval/agent/public-pair/run.mjs) stopped after **38 starts**. Its rule allows resuming only after a completed pair of blocks. The original collection is closed. No previously started attempt will run again.

- Both Codex blocks and the Claude Code examples block completed in round one.
- In the Claude Code manual block, project 01 hit the limit in eight calls. Project 02 recorded four charges and no terminal result. The [bridge](../workspace/bridge.mjs#L38) rejected a request before passing it to the provider because either the model or the streaming setting differed. The recorded failure does not distinguish the two. The request itself was not retained.
- The [separate follow-up](followup.mjs) is restricted to the exact unstarted suffix of the schedule. It validates all three complete blocks and the exact stopped prefix, writes only to new files and refuses existing follow-up ledgers. No code, private prompts or agent logs are published. This change was specified before grading.

## What can be compared

1. Keep the 38 original starts, including the interrupted task as a failure with incomplete accounting. Preserve its four measured charges. Price neither an extra call nor a zero-cost completion. Use a provisional no-final marker only when parsing this one incomplete ledger in memory. The earlier writes and check receipts for this session are unknown.
2. Collect the ten unstarted manual requests in a new cold segment. Compare their normalized openings with fresh native probes that reject requests before inference. The original opening digests were held in memory only. Probes cannot prove the earlier ten openings matched. Claude Code round one and every pooled Claude Code comparison remain inconclusive, including filters without project 02. Counts include the known work. No matched cost claim is possible for this round.
3. Run the 48 originally scheduled second-round sessions from cold blocks in their original reversed order. Compare paired opening digests directly. Preserve the same model, client versions, tools, roles, pricing, activation, grading and decision criteria. No replacement trials.
4. Keep rejecting unexpected settings before provider dispatch. If that specific rejection stops a later attempt with earlier charges, retain those charges, mark the session failed with incomplete usage, invalidate the paired block's prices and start the next request cold. An unexpected first request, other error or broken record stops the follow-up. Never infer missing charges from output text.

The only deviation from the [frozen design](DESIGN.md) is the separate handling of the interruption and remaining starts described here. Replications on clean machines should use the original collector. The follow-up is specific to these private records.
