// The read-only "ask" launcher has no file-reading tools. A literal name
// is grounds for a capability reminder only. Never resolve, open, retain,
// log, or send a name, or infer that a lookup was required or permitted.
const name = /(?:^|[\s("'‘“«¿\x60])(?:[\p{L}\p{M}\p{N}_-]+[\\/]){0,16}[\p{L}\p{M}\p{N}_.-]+\.(?:txt|md|csv|tsv|json|ya?ml)(?=$|[\s)"'’”»\x60,;:!?。！？、，]|\.(?![\p{L}\p{M}\p{N}_]))/iu;

export function sourceNotice(request) {
  if (typeof request !== 'string' || request.length > 65536 || !name.test(request)) return '';
  return 'File mention · This mode has no file-reading tools. Check that you supplied any needed text before accepting or reusing the answer.';
}

// A mention can also be a quotation or a prohibition. State the limitation
// once per session, keeping just this bit and no request or path history.
export function sourceReminder() {
  let shown = false;
  return request => {
    const note = shown ? '' : sourceNotice(request);
    if (note) shown = true;
    return note;
  };
}
