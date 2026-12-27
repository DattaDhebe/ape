import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';

// Read-only loopback. No user paths resolve against the disk, and the
// response is the same aggregate report the CLI prints, never the ledger.
export async function dashboard(storage) {
  const host = '127.0.0.1';
  const prefix = '/' + randomBytes(24).toString('hex') + '/';
  const files = new Map([['index.html', 'text/html'], ['style.css', 'text/css'],
    ['app.js', 'text/javascript']].map(([file, type]) => [
    prefix + (file === 'index.html' ? '' : file),
    { type, bytes: readFileSync(new URL('../docs/savings/' + file, import.meta.url)) },
  ]));
  let authority;
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; " +
      "connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.method !== 'GET' || req.headers.host !== authority ||
        (req.headers.origin && req.headers.origin !== 'http://' + authority)) return res.writeHead(404).end();
    if (req.url === prefix + 'summary.json') {
      try {
        const json = JSON.stringify(storage.report());
        return res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(json);
      } catch { return res.writeHead(503).end(); }
    }
    const file = files.get(req.url);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': file.type + '; charset=utf-8' }).end(file.bytes);
  });
  server.listen(0, host);
  await once(server, 'listening');
  authority = host + ':' + server.address().port;
  return { url: 'http://' + authority + prefix, server };
}
