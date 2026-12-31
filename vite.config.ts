import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// `npm start` runs the assistant server on port 3000; dev and preview forward /api to it.
const proxy = { '/api': 'http://127.0.0.1:3000' };

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    proxy,
  },
  preview: {
    host: '0.0.0.0',
    proxy,
  },
});
