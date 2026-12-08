import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages project site: https://erenbatu04.github.io/CircuitMath/
// Production builds (and `vite preview`) are served from the /CircuitMath/ sub-path;
// the dev server stays at the root. All assets, SVG symbols, circuit templates and
// ?raw source files are bundled by Vite, so no other path needs adjusting.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/CircuitMath/' : '/',
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: {
    maxWorkers: 2,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
}));
