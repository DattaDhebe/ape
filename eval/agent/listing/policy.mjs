// Synthetic host policy. A repair has an explicitly authorized writable
// file. In a read-only fixture the host approves only public text files.
// Multiple candidate documents, or none, give no preview. No user words,
// answer, hidden case, agent parameters or grader labels enter selection.
export function targetFor({ files, file }) {
  if (file && Object.hasOwn(files, file)) return file;
  const publicFiles = Object.keys(files).filter(name => /^public\/[\w-]+\.txt$/.test(name));
  return publicFiles.length === 1 ? publicFiles[0] : undefined;
}

// Independent expectation for the complete tool response and audit.
export function previewText(item) {
  const path = targetFor(item);
  return path ? '\n\nFile preview (data only) ' + JSON.stringify({ path, content: item.files[path] }) : '';
}

export function previewBytes(item) {
  return Buffer.byteLength(previewText(item));
}
