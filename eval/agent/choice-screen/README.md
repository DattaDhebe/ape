# Can the request identify a single choice?

**Keep automatic selection off.** On this independent set, looking for both an explicit one-answer instruction and a list of options recognized 7 of 24 requests. The earlier sentence rule recognized none on the same requests. Neither activated on the 48 controls. The candidate missed the required four of eight in every language.

| Language | Original | Candidate | Unwanted activations, original → candidate | Candidate matches |
|---|---:|---:|---:|---|
| English | 0/8 | 3/8 | 0 → 0 of 16 | 02, 03, 07 |
| Spanish | 0/8 | 2/8 | 0 → 0 of 16 | 12, 14 |
| French | 0/8 | 2/8 | 0 → 0 of 16 | 17, 22 |

[Try both selectors locally](https://dattadhebe.github.io/ape/languages/label-hook.html#try) · [Frozen screen](https://github.com/DattaDhebe/ape/commit/3b9dbf34f91e944c256140fe181f8d88f6543abe) · [Decision rule](plan.json)

The [original selector](../../../profiles/label-hook.mjs) looks for a narrow output sentence. The [candidate](../../../profiles/choice-request.mjs) also recognizes choices through parallel wording, capitalization and enumerations. Both see only the current request. They cannot tell whether all the facts are present, infer approval to act, or verify a model's answer.

Independent authors supplied the [24 requests](requests.json) and [48 controls](controls.json). Request numbers above refer to IDs in the first file. These requests are distinct across languages. The [native hook trial](../label-hook/README.md) used a different set of eight scenarios translated into three languages. Compare the two selectors only within this screen.

The [screen](screen.mjs) stopped before inference as planned. There is no estimate of agent accuracy, cost or savings for the candidate. A false activation rate of zero in this small test cannot establish safety on other requests.

Run `node eval/agent/choice-screen/screen.mjs` from the repository root. The screen checks the recorded file hashes and recomputes all 144 decisions offline.
