// A tiny web server for playing on this computer only. It hands out the page,
// the drawings, the game code, the bird files and the sample fight, and nothing else.
import { createServer } from 'node:http';
import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['page', 'game', 'birds', 'examples'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};

// Turns a request path into a file path, or null if it isn't one we hand out.
async function findFile(path) {
  const [folder, ...rest] = path.slice(1).split('/');
  if (!path.startsWith('/') || !FOLDERS.includes(folder) || rest.length === 0) return null;
  // No empty parts, no "..", no hidden files, and no Windows tricks (\ and :).
  if (rest.some((part) => part === '' || part.startsWith('.') || /[\\:\0]/.test(part))) return null;

  // Follow any links, then make sure we're still inside the folder.
  const home = await realpath(join(ROOT, folder));
  const file = await realpath(join(home, ...rest));
  if (!file.startsWith(home + sep) || !(await stat(file)).isFile()) return null;
  return file;
}

// Returns { type, body } for a request path, or null if there's nothing there.
async function answer(url) {
  try {
    const path = decodeURIComponent(url.split('?')[0]);
    if (path === '/birds/') {
      const names = (await readdir(join(ROOT, 'birds'))).filter((name) => name.endsWith('.json')).sort();
      return { type: TYPES['.json'], body: Buffer.from(JSON.stringify(names)) };
    }
    const file = await findFile(path === '/' ? '/page/index.html' : path);
    if (file === null) return null;
    return { type: TYPES[extname(file)] ?? 'application/octet-stream', body: await readFile(file) };
  } catch {
    return null; // a badly written address, or no such file
  }
}

// Makes the server without starting it.
export function createGameServer() {
  return createServer(async (request, response) => {
    const send = (status, type, body, extra = {}) => {
      response.writeHead(status, {
        'Content-Type': type,
        'Content-Length': body.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        ...extra,
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const text = 'text/plain; charset=utf-8';

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      send(405, text, Buffer.from('Only GET and HEAD work here.\n'), { Allow: 'GET, HEAD' });
      return;
    }
    const found = await answer(request.url);
    if (found) send(200, found.type, found.body);
    else send(404, text, Buffer.from('Not found.\n'));
  });
}

// Starts the server for this computer only. Port 0 picks any free port.
export function startServer(port) {
  return new Promise((resolve, reject) => {
    const server = createGameServer();
    server.once('error', reject);
    server.listen({ host: HOST, port }, () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

// Only when run as `npm start`, not when a test imports this file.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const port = process.env.PORT || 8080;
  try {
    const server = await startServer(port);
    console.log(`Bird War is at http://${HOST}:${server.address().port}/`);
  } catch (error) {
    console.error(
      error.code === 'EADDRINUSE'
        ? `Port ${port} is already in use. Set PORT to another number and try again.`
        : `Bird War couldn't start: ${error.message}`,
    );
    process.exitCode = 1;
  }
}
