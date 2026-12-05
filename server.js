import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const port = Number(process.env.RATE_PORT || 8787);
const host = `127.0.0.1:${port}`;
const root = resolve(process.cwd(), 'public');
const publicFiles = new Set(['/index.html', '/app.js', '/styles.css', '/data/rates.json', '/data/request.json']);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

http.createServer(async (req, res) => {
  if (req.headers.host !== host) { res.writeHead(403); res.end(); return; }
  const pathname = req.url === '/' ? '/index.html' : req.url?.split('?')[0];
  if (req.method !== 'GET' || !publicFiles.has(pathname)) { res.writeHead(404); res.end(); return; }
  try {
    const file = resolve(root, `.${pathname}`);
    if (!file.startsWith(`${root}${sep}`)) throw new Error('Invalid path');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(port, '127.0.0.1', () => console.log(`Preview 3SCP: http://${host}`));
