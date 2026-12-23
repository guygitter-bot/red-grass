import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Disabled from './Disabled';
import { applyTheme } from './lib/theme';
import './index.css';

// האפליקציה הושבתה – מוצג רק דף "הושבתה" (שמבטל את ההתראות). להחזרה: להציג שוב את App ולא לרשום מחדש את sw.js כאן
applyTheme();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Disabled />
  </StrictMode>,
);
