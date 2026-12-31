import express, { type ErrorRequestHandler } from 'express';
import { fileURLToPath } from 'node:url';
import { ask, parseInput, PublicError } from './assistant.js';

// Every call spends the key owner's money, so the limit covers all visitors together.
// On Vercel each running instance keeps its own count.
const recent: number[] = [];
function takeSlot() {
  const now = Date.now();
  while (recent.length && now - recent[0] > 3_600_000) recent.shift();
  if (recent.length >= 100 || recent.filter(t => now - t < 60_000).length >= 10) {
    throw new PublicError(429, 'Too many assistant requests. Wait a minute and try again.');
  }
  recent.push(now);
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.post('/api/ask', (req, _res, next) => {
  // Requiring JSON stops other websites from posting here with a plain form.
  next(req.is('application/json') ? undefined : new PublicError(415, 'Send JSON.'));
}, express.json({ limit: '4.5mb' }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const input = parseInput(req.body);
  takeSlot();
  res.json({ text: await ask(input) });
});
app.all('/api/ask', () => { throw new PublicError(405, 'Use POST.'); });

// Vercel serves the built frontend itself; locally this server does.
if (!process.env.VERCEL) {
  app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url)), {
    setHeaders: (res, path) => {
      res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
}

app.use((_req, res) => { res.status(404).json({ error: 'Not found' }); });

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof PublicError) return void res.status(error.status).json({ error: error.message });
  // Errors from express.json carry a type.
  if (error?.type === 'entity.too.large') return void res.status(413).json({ error: 'That upload is too large.' });
  if (error?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'The request is not valid JSON.' });
  console.error('Request failed:', error instanceof Error ? error.message : error);
  res.status(500).json({ error: 'Something went wrong on the server.' });
};
app.use(handleError);

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, error => {
    if (error) throw error;
    console.log(`CutSmart KE running on http://localhost:${port}`);
    if (!process.env.ANTHROPIC_API_KEY) console.log('ANTHROPIC_API_KEY is not set: calculators work, the assistant is off.');
  });
}

export default app;
