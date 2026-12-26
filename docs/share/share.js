'use strict';

// Only the published drafts are shareable. Ignore URL parameters,
// browser history, selections and any local project or editor state.
const byId = id => document.getElementById(id);
for (const [key, url] of [
  ['project', 'https://github.com/DattaDhebe/ape'],
  ['study', 'https://dattadhebe.github.io/ape/reporter/two-checks.html'],
  ['guides', 'https://dattadhebe.github.io/ape/defer/'],
  ['proof', 'https://dattadhebe.github.io/ape/reporter/proof.html']
]) {
  const text = byId(key + '-text').textContent;
  const post = text + '\n' + url;
  const encoded = encodeURIComponent(url);
  byId(key + '-linkedin').href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encoded;
  byId(key + '-bluesky').href = 'https://bsky.app/intent/compose?text=' + encodeURIComponent(post);
  byId(key + '-x').href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encoded;
  const status = byId(key + '-status');
  byId('copy-' + key).addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(post);
      status.textContent = 'Post and link copied.';
    } catch {
      status.textContent = 'Select the post and link above, then copy them.';
      const selection = document.getSelection?.();
      if (selection?.selectAllChildren) {
        const body = byId(key + '-post');
        body.focus();
        selection.selectAllChildren(body);
        status.textContent = 'Post selected. Use your device’s Copy command.';
      }
    }
  });
  byId(key + '-actions').hidden = false;
}
