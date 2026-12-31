# CutSmart KE

Cutting-stock plans, concrete batching and hardware price comparison for Kenyan construction sites.
Built with Vite, React and TypeScript, with a small Express server for the optional Claude assistant.

The calculators, demo preset and price comparison run in the browser and make no network calls once the page has loaded.
Only the assistant buttons call the server, and the server calls Claude.

## Setup

Needs Node 22 or newer. On Windows PowerShell use `npm.cmd` if `npm` is blocked.

```sh
npm install
npm run build
npm start          # http://localhost:3000
```

For development, run `npm start` in one terminal and `npm run dev` in another (http://localhost:5173).

### Offline stage demo

Run `npm run build` and `npm start` before going on stage, open http://localhost:3000, and press **Load Demo Preset**.
Wi-Fi can then be off. The server must stay running to serve the page.

## Environment variables

| Name | Needed | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | Only for the assistant | Read by the server, never sent to the browser |
| `PORT` | No | Server port, default 3000 (the dev proxy expects 3000) |

Locally, copy `.env.example` to `.env` and set your key. Without a key the app still works and the assistant
reports that it is not set up.

## Deploy to Vercel

1. In Vercel, choose **Add New > Project** and import the repository. `vercel.json` sets the build.
2. Under **Settings > Environment Variables**, add `ANTHROPIC_API_KEY`. Redeploy if you added it after the first build.

Vite's files are served from Vercel's CDN. `/api/*` runs the Express app in `server/index.ts` as one function,
through `api/index.ts`. Floor plan images are limited to 3 MB because Vercel rejects requests over 4.5 MB.

On other Node hosts, build with `npm install && npm run build` and start with `npm start`.

**Cost protection:** anyone who can open a public deployment can use the assistant with your key. The server allows
10 requests per minute and 100 per hour. On Vercel each running instance counts separately and restarts from zero,
so set a spend limit on your Anthropic account.

## Data

Prices are in `data/hardware_directory.json`. Yards named "Sample Yard" are illustrative, not real businesses.
Supplier phone numbers come from public listings and have not been verified.
