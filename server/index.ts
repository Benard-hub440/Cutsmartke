import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, parseInput, PublicError } from './assistant.ts';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 11 * 1024 * 1024;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

// Every call spends the key owner's money, so the limit covers all visitors together.
const recent: number[] = [];
function takeSlot() {
  const now = Date.now();
  while (recent.length && now - recent[0] > 3_600_000) recent.shift();
  if (recent.length >= 100 || recent.filter(t => now - t < 60_000).length >= 10) {
    throw new PublicError(429, 'Too many assistant requests. Wait a minute and try again.');
  }
  recent.push(now);
}

function send(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  // Requiring JSON stops other websites from posting here with a plain form.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new PublicError(415, 'Send JSON.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new PublicError(413, 'That upload is too large.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new PublicError(400, 'The request is not valid JSON.'); }
}

async function serveFile(pathname: string, res: ServerResponse) {
  const file = resolve(DIST, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
  if (!file.startsWith(resolve(DIST) + sep)) throw new Error('Outside dist');
  const data = await readFile(file);
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(data);
}

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname === '/api/ask') {
      if (req.method !== 'POST') throw new PublicError(405, 'Use POST.');
      const input = parseInput(await readJson(req));
      takeSlot();
      send(res, 200, { text: await ask(input) });
      return;
    }
    await serveFile(pathname, res);
  } catch (error) {
    if (error instanceof PublicError) send(res, error.status, { error: error.message });
    else send(res, 404, { error: 'Not found' });
  }
}).listen(PORT, () => {
  console.log(`CutSmart KE running on http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) console.log('ANTHROPIC_API_KEY is not set: calculators work, the assistant is off.');
});
