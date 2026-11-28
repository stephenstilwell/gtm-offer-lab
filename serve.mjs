import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.OFFER_LAB_PORT || 4173);
const basePath = (process.env.OFFER_LAB_BASE_PATH || '').replace(/^\/+|\/+$/g, '');
const mount = basePath ? `/${basePath}/` : '/';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
createServer(async (request, response) => {
  const pathname = request.url.split('?')[0];
  if (request.method === 'GET' && basePath && pathname === mount.slice(0, -1)) {
    response.writeHead(308, { Location: mount }).end();
    return;
  }
  const file = pathname === mount ? 'index.html' : pathname.startsWith(mount) ? pathname.slice(mount.length) : '';
  const type = types[file?.split('.').at(-1)];
  if (request.method !== 'GET' || !type || !/^[\w.-]+$/.test(file)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(`dist/${file}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Offer Lab is ready at http://127.0.0.1:${port}${mount}`));
