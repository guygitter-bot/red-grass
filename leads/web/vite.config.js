import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  // שני דפים: המערכת עצמה, והמערכת לדוגמה (/demo)
  build: { rollupOptions: { input: { main: 'index.html', demo: 'demo.html' } } },
  plugins: [react(), tailwindcss()],
});
