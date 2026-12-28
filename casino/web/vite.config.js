import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  // הגופנים כקבצים ולא בתוך ה-CSS (ה-CSP לא מתיר data: לגופנים)
  build: { assetsInlineLimit: 0 },
  plugins: [react(), tailwindcss()],
});
