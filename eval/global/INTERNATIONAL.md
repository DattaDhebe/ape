# Six more languages for the open practice set

This extension follows the [original protocol](PLAN.md) and keeps the first four languages and their measurements intact. We fixed these [translations](international.json) before running either model. The six languages add right-to-left Arabic, Simplified Chinese, Kiswahili, French, Brazilian Portuguese and German. Corrections from speakers of any language are welcome.

Each language has the same four support tickets and four order messages as English. We translate instructions and messages. Case identifiers, answer strings, literal labels and priority rules stay fixed. An independent AI review compared both instructions with English and clarified the Arabic instruction for overlapping labels. This is a practice set with public answers. A contribution may use any language, region, script or programming language.

Run the existing runner and grader with the same parameters and model digests as the original study. For each of Qwen2.5 Coder 7B and Qwen3 4B Instruct, run 48 cases in two orders with two prompts per case. That gives 192 calls per model and 384 new calls in total. Keep the original 256 calls separate. Show first passes, paired gains and losses, truncations, input and output tokens and estimated cost per success for each language, model, task and round. Retain failures and identify incomplete runs.

Use $1 per million input tokens and $4 per million output tokens without cache discounts. The two supplied instructions have zero model preparation cost. Use no retry or extra paid tool. A response gets one attempt. Mark per-success cost undefined for zero successes. Treat the two rounds as repeats of four examples per task. Draw no conclusions about relative language difficulty, billing for hosted agents or automatic optimization from this exercise.

```sh
node eval/global/run.mjs --cases eval/global/international.json
node eval/global/run.mjs --cases eval/global/international.json --model qwen2.5-coder:7b --out coder.local.json
node eval/global/run.mjs --cases eval/global/international.json --model qwen3:4b-instruct --out qwen3.local.json
node eval/global/report.mjs --cases eval/global/international.json coder.local.json qwen3.local.json --rounds --rates 1,4
```
