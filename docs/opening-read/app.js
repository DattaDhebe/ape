'use strict';

const { examples, openingRead } = window.apeOpening;
const get = id => document.getElementById(id);
const labels = { code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing', control: 'Wait' };
const languages = { en: 'English', es: 'Spanish', fr: 'French' };
const picker = get('example');
for (const [i, item] of examples.entries()) {
  const option = document.createElement('option');
  option.value = String(i);
  option.textContent = (i + 1) + ' · ' + languages[item.language] + ' · ' + labels[item.workload] +
    (item.target ? ' · ' + item.target : '');
  picker.append(option);
}

function render() {
  const item = examples[Number(picker.value)];
  const request = get('request').value;
  const approved = get('approval').checked;
  const result = openingRead(request, { approved, files: item.approved });
  const selected = result?.path ?? null;
  const verdict = get('verdict');
  const title = document.createElement('strong');
  const detail = document.createElement('p');
  title.textContent = selected ? 'Would read ' + selected : 'Leave the first turn to the agent';
  const original = request === item.request;
  if (!approved) detail.textContent = 'No files are approved for automatic reading.';
  else if (!original) detail.textContent = 'Edited request. The decision is a suggestion. Check the scope before using a file.';
  else if (selected === item.target) detail.textContent = selected
    ? 'Matches the file required by this example.'
    : 'Correctly left this example alone.';
  else detail.textContent = selected ? 'Unwanted read. This example requires a different decision.' :
    'Missed file. The agent still needs ' + item.target + ' to complete this task.';
  verdict.dataset.state = !original || !approved ? 'neutral' : selected === item.target ? 'match' : 'miss';
  verdict.replaceChildren(title, detail);
  get('files').replaceChildren(...item.approved.map(file => {
    const li = document.createElement('li');
    li.textContent = file.path;
    if (selected === file.path) li.className = 'picked';
    return li;
  }));
}

function restore() {
  const item = examples[Number(picker.value)];
  get('request').value = item.request;
  get('request').lang = item.language;
  get('approval').checked = true;
  render();
}

picker.addEventListener('change', restore);
get('restore').addEventListener('click', restore);
get('request').addEventListener('input', render);
get('approval').addEventListener('change', render);
picker.value = '0';
restore();
get('interactive').hidden = false;
