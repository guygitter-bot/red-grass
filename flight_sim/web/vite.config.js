import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  // גופן קטן שנארז לתוך ה-CSS נחסם ב-CSP (font-src 'self')
  build: { assetsInlineLimit: 0 },
  plugins: [react(), tailwindcss()],
  // בדיקות הטייס האוטומטי מחשבות טיסות שלמות, ובמחשב איטי חמש שניות לא מספיקות
  test: { testTimeout: 30000 },
});
