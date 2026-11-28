// A tiny static server for game/ (Node 22, standard library only), so the entry can be played
// locally without a build step: `node serve.ts` serves game/ on http://localhost:8080.
//
// It sends the MIME types a browser game needs, answers HEAD, refuses any path outside game/, and
// otherwise does nothing clever: this is a development convenience, not a web server for the
// internet. `--open` starts the desktop browser on the game, and `--shot=name` opens a staged scene.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);

/** Read `--name value` or `--name=value` from the arguments. */
function arg(name: string, fallback: string | null = null): string | null {
  const withEquals = args.find((a) => a.startsWith(`--${name}=`));
  if (withEquals) return withEquals.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  return index === -1 || index === args.length - 1 ? fallback : args[index + 1];
}

const requested = Number(arg('port', '8080'));
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;
const host = arg('host', '127.0.0.1') ?? '127.0.0.1';
const verbose = args.includes('--verbose');
const shot = arg('shot');
const open = args.includes('--open');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

/** The file a request path points at, or null when it is outside game/ or not a file. */
function resolveTarget(pathname: string): string | null {
  let path = pathname === '/' ? '/index.html' : pathname;
  // A directory path serves its own index.html, the way a static host would.
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(join(root, normalize(path)));
  if (file !== root && !file.startsWith(root + sep)) return null;
  try {
    const stats = statSync(file);
    if (stats.isFile()) return file;
    if (stats.isDirectory()) {
      const index = join(file, 'index.html');
      return statSync(index).isFile() ? index : null;
    }
  } catch {
    // Missing: the caller answers 404.
  }
  return null;
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }

  const file = resolveTarget(pathname);
  if (!file) {
    const outside = pathname.includes('..');
    if (verbose) console.log(`${outside ? 403 : 404} ${pathname}`);
    response
      .writeHead(outside ? 403 : 404, { 'content-type': 'text/plain; charset=utf-8' })
      .end(outside ? 'forbidden' : 'not found');
    return;
  }

  const stats = statSync(file);
  if (verbose) console.log(`${request.method ?? 'GET'} ${pathname} ${stats.size} bytes`);
  const headers: Record<string, string> = {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': String(stats.size),
    // The game must be played from the files on disk while it is being built: never serve a stale
    // module from the browser's cache after an edit.
    'cache-control': 'no-store, must-revalidate',
    'last-modified': stats.mtime.toUTCString(),
    'x-content-type-options': 'nosniff',
  };
  if (request.method === 'HEAD') {
    response.writeHead(200, headers).end();
    return;
  }
  response.writeHead(200, headers);
  createReadStream(file).pipe(response);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') console.error(`port ${port} is already in use: pass --port <n> or stop the other server`);
  else console.error(error.message);
  process.exit(1);
});

server.listen(port, host, () => {
  const base = `http://localhost:${port}`;
  const query = shot ? `/?seed=1234&shot=${encodeURIComponent(shot)}` : '/?seed=1234';
  console.log(`game/ is on ${base} (bound to ${host})`);
  console.log(`open ${base}${query}  (the seed fixes the world; drop it for a new one)`);
  if (open) {
    const url = `${base}${query}`;
    const command = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const openArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    try {
      spawn(command, openArgs, { stdio: 'ignore', detached: true }).unref();
    } catch {
      console.log('could not start a browser; open the address above yourself');
    }
  }
});

// Ctrl-C ends the server quietly instead of leaving the port in a half-closed state.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}
