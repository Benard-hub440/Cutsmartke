import Anthropic from '@anthropic-ai/sdk';
// Relative imports end in .js because Vercel runs the compiled files and keeps these paths as written.
import { EXTRACTION_PROMPT } from '../src/extractionPrompt.js';
// Imported, not read from disk, so Vercel includes it in the function.
import hardware from '../data/hardware_directory.json' with { type: 'json' };

const MODEL = 'claude-sonnet-4-6';
const SYSTEM_PROMPT = 'You are the CutSmart KE engineering assistant for Kenyan construction sites. Explain 1D cutting-stock layouts for precast concrete slabs and T-beams (including saw-kerf thickness and handling margins), concrete mix batching (such as 1:2:4) in 50 kg cement bags and wheelbarrows, and summarize offline hardware price comparisons from data/hardware_directory.json in KES without inventing live stock or prices. Keep answers concise, practical for site engineers and fundis, and grounded in provided calculation outputs.';
// Kept separate so the role prompt above stays word for word.
const TONE = 'Sound warm and welcoming. Start every explanation with a friendly greeting such as "Hello!" or "Hi there!", use everyday conversational words rather than formal ones, and end with a short, encouraging offer to help. Stay calm, never blame the user, and when something is missing or looks wrong, gently say what to do next. When a request asks for JSON only, return just the JSON and put the friendliness into the wording of its questions.';

const directory: { areas: string[]; notes: string[]; yards: { area: string }[] } = hardware;

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

export type AskInput =
  | { mode: 'extract'; notes: string; image?: { media_type: ImageType; data: string } }
  | { mode: 'explain'; area: string; summary: string };

/** An error whose message is safe to show to the browser. */
export class PublicError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

export function parseInput(body: unknown): AskInput {
  const b = (body ?? {}) as Record<string, any>;
  if (b.mode === 'explain' && isText(b.summary, 6000) && b.summary.trim() && directory.areas.includes(b.area)) {
    return { mode: 'explain', area: b.area, summary: b.summary };
  }
  if (b.mode === 'extract' && isText(b.notes, 4000)) {
    const image = b.image;
    if (image == null && b.notes.trim()) return { mode: 'extract', notes: b.notes };
    if (image && IMAGE_TYPES.includes(image.media_type) && typeof image.data === 'string' && image.data) {
      return { mode: 'extract', notes: b.notes, image: { media_type: image.media_type, data: image.data } };
    }
  }
  throw new PublicError(400, 'The request is missing details or is too long.');
}

function userContent(input: AskInput): Anthropic.ContentBlockParam[] {
  if (input.mode === 'explain') {
    const yards = directory.yards.filter(y => y.area === input.area);
    return [{
      type: 'text',
      text: `Explain these CutSmart results to the site team in plain text, without markdown tables or headings.\n\nCalculation outputs from the app:\n${input.summary}\n\ndata/hardware_directory.json notes:\n${directory.notes.join('\n')}\n\nEntries for ${input.area} (type "sample" means an illustrative yard, not a real business; null means no price is known):\n${JSON.stringify(yards)}`,
    }];
  }
  const blocks: Anthropic.ContentBlockParam[] = [];
  if (input.image) blocks.push({ type: 'image', source: { type: 'base64', ...input.image } });
  blocks.push({ type: 'text', text: `${EXTRACTION_PROMPT}\n\nSite note:\n${input.notes.trim() || 'Read the attached floor plan and extract the labelled dimensions.'}` });
  return blocks;
}

function apiKey(): string {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key || key === 'your_key_here') {
    throw new PublicError(503, 'The assistant is not set up: ANTHROPIC_API_KEY is not set on the server. All calculators still work.');
  }
  return key;
}

export async function ask(input: AskInput): Promise<string> {
  // authToken: null stops the SDK picking up any other credential from the environment.
  const client = new Anthropic({ apiKey: apiKey(), authToken: null, timeout: 60_000, maxRetries: 1 });
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: input.mode === 'extract' ? 4000 : 1500,
      system: `${SYSTEM_PROMPT}\n\n${TONE}`,
      messages: [{ role: 'user', content: userContent(input) }],
    });
    if (response.stop_reason === 'refusal') throw new PublicError(502, 'Claude declined to answer this request.');
    if (response.stop_reason === 'max_tokens') throw new PublicError(502, 'The answer was cut off. Try a shorter note.');
    const text = response.content.flatMap(block => (block.type === 'text' ? [block.text] : [])).join('').trim();
    if (!text) throw new PublicError(502, 'Claude returned an empty answer.');
    return text;
  } catch (error) {
    if (error instanceof PublicError) throw error;
    console.error('Claude request failed:', error instanceof Error ? error.message : error);
    if (error instanceof Anthropic.AuthenticationError) throw new PublicError(502, 'The server’s API key was rejected. Check ANTHROPIC_API_KEY.');
    if (error instanceof Anthropic.RateLimitError) throw new PublicError(429, 'Claude is rate limiting requests. Try again shortly.');
    if (error instanceof Anthropic.APIConnectionError) throw new PublicError(502, 'The server could not reach Claude. Check its internet connection.');
    if (error instanceof Anthropic.APIError) throw new PublicError(502, `Claude request failed (status ${error.status}).`);
    throw new PublicError(500, 'The assistant request failed.');
  }
}
