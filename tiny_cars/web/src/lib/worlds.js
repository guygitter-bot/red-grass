// העולמות: עולם חדש = רשומה כאן + ארבעה קבצים ב-public/assets (ראו README)
export const LEVELS = 5;

// tall / low = אילו חפצים (0-3 גבוהים, 4-7 נמוכים) מופיעים בצדדים, וכמה צפוף
export const WORLDS = [
  {
    id: 'garden', name: 'חממת העגבניות', line: 'בין הגפנים והחסה', seed: 11,
    planks: ['#ffffff', '#f6e7d2', '#efdcc4'], paint: '#ffd21f', ground: '#ffe9d2', groundScale: 4,
    fog: '#b9d3a0', sun: '#fff0cf', sunPower: 2.7, sky: '#eaf6e0', bounce: '#6d5a3c', dapple: 0.6,
    tall: [0, 1, 2, 3, 0, 1], tallSize: [5, 7.6], tallGap: 0.62, tallRows: 4,
    low: [4, 4, 5, 5, 6, 6], lowSize: [0.95, 1.7], lowGap: 0.42,
    big: [7], block: 7, ball: { kind: 'tomato', color: '#e0301e' }, hang: 7,
    motes: { color: '#fff6cf', size: 0.05, fall: -0.06 }, accent: '#e23b22',
  },
  {
    id: 'kitchen', name: 'המטבח של סבתא', line: 'צנצנות, עוגיות וקומקום', seed: 22,
    planks: ['#fff3df', '#f0d3a8', '#e2b987'], paint: '#ff6b4a', ground: '#ffffff', groundScale: 9,
    fog: '#e8dcc6', sun: '#fff0d6', sunPower: 2.6, sky: '#fffaf0', bounce: '#c9b18c', dapple: 0.22,
    tall: [0, 1, 2, 3], tallSize: [3.4, 5.4], tallGap: 1.7, tallRows: 3,
    low: [4, 5, 6, 7], lowSize: [1.1, 1.9], lowGap: 1.15,
    big: [5, 7], block: 5, ball: { kind: 'orange', color: '#ff8a14' }, hang: null,
    motes: { color: '#ffffff', size: 0.035, fall: -0.03 }, accent: '#c8371f',
  },
  {
    id: 'kids', name: 'חדר הילדים', line: 'קוביות, דובי ורכבת', seed: 33,
    planks: ['#ff8f86', '#ffd76b', '#8fd6a2', '#86bff2'], paint: '#ff5a93', ground: '#ffffff', groundScale: 6,
    fog: '#cfe0e4', sun: '#fff2d8', sunPower: 2.5, sky: '#f2fbff', bounce: '#8fc7c4', dapple: 0.18,
    tall: [0, 1, 2, 3], tallSize: [3.2, 5.6], tallGap: 1.6, tallRows: 3,
    low: [4, 5, 6, 7], lowSize: [1.2, 2.1], lowGap: 1.2,
    big: [4, 6], block: 6, ball: { kind: 'ball', color: '#ff4f6d' }, hang: null,
    motes: { color: '#fffbe8', size: 0.035, fall: -0.02 }, accent: '#2f7fd6',
  },
  {
    id: 'beach', name: 'חוף הים', line: 'דקלים, צדפים וארמון חול', seed: 44,
    planks: ['#e9e3d6', '#d9cfbd', '#c9c0b0'], paint: '#19b6c9', ground: '#ffffff', groundScale: 6,
    fog: '#e6dcc0', sun: '#fff3d2', sunPower: 3, sky: '#dff4ff', bounce: '#e0bd80', dapple: 0.38,
    tall: [0, 1, 2, 3, 0, 1], tallSize: [3.4, 6.6], tallGap: 1.15, tallRows: 4,
    low: [4, 5, 6, 7, 6], lowSize: [1, 1.8], lowGap: 1.35,
    big: [4], block: 5, ball: { kind: 'beachball', color: '#ffffff' }, hang: null,
    motes: { color: '#ffffff', size: 0.03, fall: 0.05 }, accent: '#0e8fa3',
  },
  {
    id: 'snow', name: 'יער השלג', line: 'אשוחים, פנסים ואיש שלג', seed: 55,
    planks: ['#d8c6b4', '#c9b5a2', '#bda996'], paint: '#e23b3b', ground: '#f4f7ff', groundScale: 8,
    fog: '#dcd3dc', sun: '#ffdcb8', sunPower: 2.3, sky: '#dfe6ff', bounce: '#b9c6e6', dapple: 0.25,
    tall: [0, 1, 0, 1, 2, 3], tallSize: [4.6, 8], tallGap: 0.95, tallRows: 4,
    low: [5, 5, 6, 7, 4], lowSize: [1, 1.8], lowGap: 1.1,
    big: [4], block: 6, ball: { kind: 'snowball', color: '#ffffff' }, hang: null,
    motes: { color: '#ffffff', size: 0.075, fall: -0.9 }, accent: '#c62f3a',
  },
];

export const worldById = (id) => WORLDS.find((w) => w.id === id) || WORLDS[0];
