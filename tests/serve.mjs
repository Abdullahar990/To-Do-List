// Static server for the tests, sending the same headers as vercel.json, so the CSP is tested too.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const root = new URL('../', import.meta.url);
const { headers } = JSON.parse(await readFile(new URL('vercel.json', root))).headers[0];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://x').pathname.slice(1) || 'index.html';
  try {
    const body = await readFile(new URL(path, root));
    for (const { key, value } of headers) response.setHeader(key, value);
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    // Vercel does the same with 404.html.
    for (const { key, value } of headers) response.setHeader(key, value);
    response.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(await readFile(new URL('404.html', root)));
  }
}).listen(Number(process.argv[2] ?? 3490), '127.0.0.1', () => console.log('Ready'));
