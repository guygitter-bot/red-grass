import { createRoot } from 'react-dom/client';
import '@fontsource/modak/latin-400.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-800.css';
import './index.css';
import App from './App.jsx';
import { watchInstall } from './lib/install.js';

watchInstall(); // לפני הציור: האירוע של כרום מגיע מוקדם
createRoot(document.getElementById('root')).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
