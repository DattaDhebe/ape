// Disposable project only. The hook may read one receipt and has no
// permission to run a process, inspect the project or write anything.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

async function submit() {
  let text = '';
  for await (const block of process.stdin.setEncoding('utf8')) {
    if (text.length + block.length > 65536) return;
    text += block;
  }
  const event = JSON.parse(text);
  if (event.hook_event_name !== 'UserPromptSubmit' || typeof event.prompt !== 'string') return;
  const receipt = JSON.parse(readFileSync(new URL('./receipt.json', import.meta.url), 'utf8'));
  if (!receipt || receipt.request !== createHash('sha256').update(event.prompt).digest('hex') ||
      typeof receipt.text !== 'string' ||
      !/^Project tests ran for this request on the initial files\. Total \d+, passed \d+, failed \d+, skipped \d+, cancelled \d+, todo \d+\.$/.test(receipt.text)) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: receipt.text },
  }) + '\n');
}

try { await submit(); } catch { /* Missing or unverifiable evidence leaves the turn alone. */ }
