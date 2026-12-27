# Starter comparison

This is an open practice set for [issue #1](https://github.com/DattaDhebe/ape/issues/1). It tests supplied instructions with local models. It makes no estimate of automatic prompt generation or agent performance.

Before collecting responses we fixed [the inputs](practice.json), [runner](run.mjs) and these choices.

- English, Hindi, Japanese and Spanish. Four support tickets and four order messages per language. Same case IDs, output strings and order for each task. The instructions and messages use the target language. Model answers use the specified machine labels.
- Compare the two human-readable instruction variants on each input in a new chat. Keep the answer key out of both messages. Grade one case-sensitive string after trimming outer whitespace. Extra text and truncated generations fail. Each case has one shot. First and eventual accuracy are identical.
- Run Qwen2.5 Coder 7B and Qwen3 4B Instruct **separately** under local Ollama 0.40.22. Retain each model digest. Use temperature 0, seed 42, 4,096 context tokens, at most 128 generated tokens and thinking disabled. Start a separate server per round with cloud access disabled. One warm slot permits caching. In round one send the baseline first on every case. Reverse both case and instruction order in round two. Total planned calls are 4 × 8 × 2 × 2 × 2 = 256.
- Report each language, model and task separately for both rounds and pooled. Count paired passes gained and lost and all measured input and output tokens including failures. Use $1 per million input tokens and $4 per million output tokens for illustration. The runtime lacks itemized cache rates. Price every reported input token at the same rate. Include no discount, retries or external tool charges. Both supplied prompts require zero model setup calls. Keep the same price over 200 uses. Exclude local hardware, electricity and authoring time.
- Cost per success equals estimated spend divided by passes. Zero passes make it undefined. Missing or invalid charges invalidate a comparison. Keep incomplete runs separate and disclose interruptions. Never infer reliability from shorter prompts alone.

The cases and answer keys are public. They can be used to develop and debug a method. Use separately frozen, unseen tasks for any claim about generalization. No change to default instructions or claim toward the end-to-end 30% goal follows from this practice set.
