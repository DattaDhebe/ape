// Call only after accepting a request for a local event stream. Some
// clients disconnect before the first byte of a buffered, slow response.
// Comments carry no model content or usage. Keep draining and charging the
// upstream request even if the downstream client disconnects.
export async function whileBuffered(res, work, interval = 15000) {
  if (!Number.isSafeInteger(interval) || interval < 1) throw Error('Expected a positive interval.');
  const alive = () => !res.destroyed && !res.writableEnded && !res.writableFinished;
  let comments = 0;
  const pulse = () => {
    if (!alive() || res.writableNeedDrain) return;
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(': waiting\n\n');
    comments++;
  };
  pulse();
  const timer = setInterval(pulse, interval);
  timer.unref();
  try {
    const result = await work();
    return { result, comments, connected: alive() };
  } finally {
    clearInterval(timer);
  }
}
