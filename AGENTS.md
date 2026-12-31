# AGENTS.md

## Project

This is a Vite + React + TypeScript app named `cutsmart-ke`.

## Setup and commands

- Install dependencies: `npm.cmd install`
- Start development server: `npm.cmd run dev -- --host 0.0.0.0`
- Build for production: `npm.cmd run build`
- Preview the production build: `npm.cmd run preview`

The development server runs at `http://localhost:5173/` by default. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by execution policy.

## Source layout

- `src/main.tsx` — application entry point
- `index.html` — Vite HTML entry
- `vite.config.ts` — Vite configuration

## Guidelines

- Keep changes focused and avoid unrelated rewrites.
- Use TypeScript and React patterns already present in the codebase.
- Preserve the existing UI and behavior unless the task explicitly requests changes.
- Run `npm.cmd run build` after code changes to catch TypeScript and bundling errors.
- Do not commit secrets, generated files, or dependency directories such as `node_modules`.
