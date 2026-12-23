import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyTheme } from './lib/theme';
import { parseRoute } from './lib/route';
import '@fontsource-variable/handjet/wght.css';
import '@fontsource/ibm-plex-sans-hebrew/400.css';
import '@fontsource/ibm-plex-sans-hebrew/500.css';
import '@fontsource/ibm-plex-sans-hebrew/700.css';
import './index.css';

applyTheme();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// רק לצוות – לקוח שממלא טופס לא "מתקין" כלום
if ('serviceWorker' in navigator && import.meta.env.PROD && parseRoute().screen !== 'public') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
