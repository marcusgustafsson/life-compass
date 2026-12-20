import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const proxy = Object.fromEntries(
  ['/health', '/api', '/auth'].map((path) => [
    path,
    process.env.API_URL ?? 'http://127.0.0.1:3001',
  ]),
);
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
