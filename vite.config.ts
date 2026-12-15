import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, mirror the Netlify proxy so http://v0.ovapi.nl works without mixed-content errors.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/ovapi': {
        target: 'http://v0.ovapi.nl',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/ovapi/, ''),
      },
    },
  },
});
