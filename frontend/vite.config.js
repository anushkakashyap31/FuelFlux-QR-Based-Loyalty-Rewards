import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In production the frontend is served same-origin with the API (or
// VITE_API_BASE_URL points at the backend). In development we proxy API
// calls to the FastAPI backend running on port 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // Convenience so the "API docs" link works in dev too.
      '/docs': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/openapi.json': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 5173,
  },
});