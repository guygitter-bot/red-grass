// ציוני דרך: מקום, רדיוס שמפנים סביבו מבנים רגילים, ותיבות להתנגשות. הציור ב-three/marks.js
export const MARKS = [
  { id: 'azrieli', name: 'מגדלי עזריאלי', lat: 32.07445, lon: 34.79165, clear: 135 },
  { id: 'sarona', name: 'עזריאלי שרונה', lat: 32.0704, lon: 34.7886, clear: 48 },
  { id: 'aviv', name: 'מגדל משה אביב', lat: 32.0843, lon: 34.8047, clear: 48 },
  { id: 'shalom', name: 'מגדל שלום', lat: 32.0641, lon: 34.7702, clear: 60 },
  { id: 'reading', name: 'רידינג', lat: 32.1028, lon: 34.7775, clear: 110 },
  { id: 'bahai', name: 'הגנים הבהאיים', lat: 32.8143, lon: 34.9871, clear: 190 },
  { id: 'sail', name: 'מגדל המפרש', lat: 32.8176, lon: 35.0009, clear: 45 },
  { id: 'eshkol', name: 'מגדל אשכול', lat: 32.7617, lon: 35.0196, clear: 110 },
  { id: 'port', name: 'נמל חיפה', lat: 32.8215, lon: 35.0065, clear: 10 },
  { id: 'dome', name: 'הר הבית', lat: 31.7779, lon: 35.2354, clear: 205 },
  { id: 'chords', name: 'גשר המיתרים', lat: 31.7887, lon: 35.2, clear: 90 },
  { id: 'masada', name: 'מצדה', lat: 31.3156, lon: 35.3535, clear: 300 },
  { id: 'acropolis', region: 'athens', name: 'האקרופוליס', lat: 37.9715, lon: 23.7262, clear: 230 },
  { id: 'colosseum', region: 'rome', name: 'הקולוסיאום', lat: 41.8902, lon: 12.4922, clear: 150 },
  { id: 'sagrada', region: 'barcelona', name: 'סגרדה פמיליה', lat: 41.4036, lon: 2.1744, clear: 95 },
];

// שלושת מגדלי עזריאלי: היסט ממרכז המתחם, גובה וצורה. ביניהם עוברים בטיסה.
export const AZRIELI = [
  { dx: -8, dz: -62, r: 23, h: 187, kind: 'round' },
  { dx: -44, dz: 52, r: 27, h: 169, kind: 'tri' },
  { dx: 62, dz: 34, r: 22, h: 154, kind: 'square' },
];
