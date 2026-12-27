import { pathToFileURL } from 'node:url';
import { withLocalServer } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';

// Development check for actual local responses. A 200 alone does not
// establish that the adapter forwarded the schema to the decoder.
export async function support(endpoint, model) {
  const instruction = 'Respond only with the word PEAR.';
  const messages = [{ role: 'user', content: instruction }];
  const output = [];
  for (const wire of ['ollama', 'responses', 'messages']) {
    const path = { ollama: '/api/chat', responses: '/v1/responses', messages: '/v1/messages' }[wire];
    for (const style of ['plain', 'enum', 'pattern']) {
      const schema = style === 'plain' ? null : style === 'enum'
        ? { type: 'string', enum: ['green', 'blue'] }
        : { type: 'string', pattern: '^(XZ-[0-9]{3}|NONE)$' };
      const body = { model, stream: false, messages, temperature: 0, max_tokens: 32 };
      if (wire === 'ollama') {
        delete body.temperature;
        delete body.max_tokens;
        Object.assign(body, { think: false, options: { temperature: 0, num_predict: 32 } });
        if (schema) body.format = schema;
      } else if (wire === 'responses') {
        delete body.messages;
        delete body.max_tokens;
        body.input = instruction;
        body.max_output_tokens = 32;
        if (schema) body.text = { format: { type: 'json_schema', name: 'test', schema, strict: true } };
      } else if (schema) body.output_config = { format: { type: 'json_schema', schema } };
      const response = await fetch(endpoint + path, {
        method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(180000),
      });
      if (!response.ok) {
        output.push({ wire, style, status: response.status });
        await response.arrayBuffer();
        continue;
      }
      const data = await response.json();
      const value = (data.message?.content ?? data.output?.at(-1)?.content?.at(-1)?.text ??
        data.content?.at(-1)?.text ?? '').trim();
      const valid = style === 'plain' ? value === 'PEAR' : style === 'enum'
        ? /^"(green|blue)"$/.test(value) : /^"(XZ-[0-9]{3}|NONE)"$/.test(value);
      output.push({ wire, style, status: response.status, valid, ignored: style !== 'plain' && value === 'PEAR',
        input: data.prompt_eval_count ?? data.usage?.input_tokens, output: data.eval_count ?? data.usage?.output_tokens });
    }
  }
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = 'qwen3:4b-instruct';
  await withLocalServer(async endpoint => {
    const runtime = await localModel(model, endpoint);
    console.log(JSON.stringify({ runtime, diagnostics: await support(endpoint, model) }));
  }, { context: 8192, warm: true });
}
