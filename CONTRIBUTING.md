# Contributing

## Join the global challenge

[Review prompts in ten languages](https://dattadhebe.github.io/ape/languages/practice.html) or [add your own language](https://dattadhebe.github.io/ape/languages/practice.html#translate). The offline editor pairs your translation with English examples and keeps the expected answers identical. You can contribute a single correction or test a new language without running a model.

APE welcomes contributions year-round, from every country and in any language. [Issue #1](https://github.com/DattaDhebe/ape/issues/1) is open to individuals, classrooms, local meetups and international open-source communities. A single example or translation review is useful. No event registration, paid API or model is required.

- **Know a language?** Read [a ticket and its shorter instruction](eval/global/practice.json). Check whether the same user would receive the same answer. Comment on the issue with the language, case ID and one phrasing that changes the decision.
- **Want to add a case?** Follow the [starter guide](eval/global/README.md#add-a-language-or-task). Send a small pull request with a synthetic example and its grading rule. You can write the explanation in your preferred language.
- **Have a local model?** [Run both versions](eval/global/README.md#run-your-own-comparison). Include the model digest, settings, cases, losses and usage. Redact private information before sharing.

## Other prompts and benchmarks

A useful contribution shows the decision a model gets wrong and supplies a small test that would catch it. Try a different language, a boundary case, or a prompt you use repeatedly.

1. Fork the repo and create a branch. Use invented or public examples. Remove customer text, secrets, paths, account IDs and other private details.
2. For a repeatable task, copy [the reviews fixture](examples/reviews.json) to a new file. Include typical inputs, at least one exception and the expected output for each. Keep labels out of the rewrite request.
3. Run `node --test` on Node.js 22 or 24. Tests run offline. No npm install or API key is required.
4. If you have a local model, run `node optimize.mjs --model YOUR_MODEL --task YOUR_FILE`. Include both successes and failures in your pull request. Share model, settings, input and output counts, and any setup cost.

For an instruction change, explain the behavior it fixes. Update the corresponding [benchmark records](eval/README.md) with a real run. If you cannot run the model, open a draft PR and flag which records need refreshing. Keep measurement data separate from model inputs.

Reports can contain model responses and private examples. Inspect the staged diff before publishing. Files ending in `.local.json` are ignored for local experiments.

The browser library includes only the public fixtures listed in [the export script](scripts/export-prompts.mjs). After changing a listed fixture, its results or the shared instructions, run `node scripts/export-prompts.mjs` and `node scripts/export-guides.mjs` to refresh the app, prompt guides and sitemap. Edit guide copy in the generator. Refresh any affected guide's `preview.png` with a 1200 × 630 browser screenshot before entering answers. Run `node --test` to check that each example matches its recorded result. To test the offline app, run `node scripts/bundle.mjs prompt-workbench.html` and open the new file in a browser.
