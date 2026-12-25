(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const client = get('client');
  const folder = get('folder');
  const size = n => n.toLocaleString('en-US') + ' bytes';

  function guide(path, loads) {
    const item = document.createElement('li');
    const name = document.createElement('code');
    const status = document.createElement('span');
    name.textContent = path;
    status.textContent = loads ? 'Auto-loads' : 'Lookup only';
    if (loads) status.className = 'loads';
    item.append(name, status);
    return item;
  }

  function render() {
    const { file, root, sections, bytes, originalBytes } = scopeGuides[client.value];
    const local = sections.find(section => section.path === folder.value);
    const other = sections.find(section => section !== local);
    const localBytes = local ? new TextEncoder().encode(local.text).length : 0;
    get('before').textContent = size(originalBytes);
    get('after').textContent = size(bytes + localBytes);
    get('full').max = get('scoped').max = Math.max(originalBytes, bytes + localBytes);
    get('full').value = originalBytes;
    get('scoped').value = bytes + localBytes;
    get('breakdown').textContent = local
      ? 'Root ' + size(bytes) + ' + ' + local.path + ' ' + size(localBytes)
      : 'Root guide only. No optional reference loads here.';
    get('files').replaceChildren(guide(file, true),
      ...sections.map(s => guide(s.path + '/' + file, s === local)));
    get('other').textContent = other.path + '/' + file;
    get('root-file').textContent = file;
    get('root-text').textContent = root;
    get('local').hidden = !local;
    get('local-file').textContent = local ? local.path + '/' + file : '';
    get('local-text').textContent = local?.text ?? '';
    get('guide').textContent = file;
    get('preview').textContent = 'npx --ignore-scripts DattaDhebe/ape scope --agent ' + client.value;
  }

  for (const { path } of scopeGuides.codex.sections) {
    const option = document.createElement('option');
    option.value = option.textContent = path;
    folder.append(option);
  }
  folder.value = scopeGuides.codex.sections[0].path;
  client.addEventListener('change', render);
  folder.addEventListener('change', render);
  render();
  get('demo').hidden = false;
  get('fallback').hidden = true;
})();
