# Fresh two-label decision screen

The original frozen reader selected 0 of 12 new requests and declined all 80 controls. Project file access was not the cause. None of the twelve requests parsed. There were no model calls. Keep that result and those twelve requests separate. Do not use the prompts to revise the reader.

A separate author supplied practice wording for a second recognizer including output-first instructions, literal Markdown spans, simple pronouns referring to one field, and trailing alternatives. The [practice cases](../../../test/branch.test.mjs) are development data. This revision keeps the [original design](DESIGN.md) and thresholds but uses twelve independent replacements and adds 64 new negative controls. Test the first 80 controls again as regression checks. Require no activations on the sixteen other project tasks. The first screen and the later screen each retain their own implementation.

The recognizer may form one internal comparison for a local read. The original user text must be passed unchanged to the agent if lookup or a check fails. Neither study selects a label from agent prose.
