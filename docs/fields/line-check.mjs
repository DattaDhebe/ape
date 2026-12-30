import { sourceLines } from './source-lines.mjs';

const snippet = document.getElementById('snippet');
const reply = document.getElementById('reply');
const message = document.getElementById('range');
const select = document.getElementById('select');

function update() {
  const result = sourceLines(snippet.value, reply.value);
  select.disabled = !result;
  if (result) {
    message.textContent = result.first === result.last ? 'Inside the fence · Line ' + result.first :
      'Inside the fence · Lines ' + result.first + '–' + result.last;
  } else message.textContent = 'No clear match. Review the complete reply.';
  return result;
}

select.addEventListener('click', () => {
  const result = update();
  if (!result) return;
  // Textarea values use LF, including text pasted from CRLF sources.
  const lines = reply.value.split('\n');
  const start = lines.slice(0, result.first - 1).join('\n').length + 1;
  const end = lines.slice(0, result.last).join('\n').length;
  reply.focus();
  reply.setSelectionRange(start, end);
});
document.getElementById('restore').addEventListener('click', () => {
  for (const field of [snippet, reply]) field.value = field.defaultValue;
  update();
});
for (const field of [snippet, reply]) field.addEventListener('input', update);
update();
