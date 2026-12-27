import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-hebrew/400.css';
import '@fontsource/ibm-plex-sans-hebrew/600.css';
import '@fontsource/ibm-plex-sans-hebrew/700.css';
import '@fontsource-variable/noto-sans-hebrew/wdth.css';
import App from './App.jsx';
import './index.css';

// בלי StrictMode: הוא מרכיב כל מסך פעמיים, והמנוע התלת־ממדי היה נטען פעמיים
createRoot(document.getElementById('root')).render(<App />);
