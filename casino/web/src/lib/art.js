// הגרפיקה נאפתה ב-casino/tools/bake_art.py מצילומים של חפצים אמיתיים (CC0)
export const art = (name) => `art/${name}.webp`;

export const NAMES = {
  mask: 'Golden mask', scarab: 'Scarab ring', bird: 'Winged ba-bird', collar: 'Jeweled collar', ram: "Ram's head",
  crown: 'Serpent bracelet', falcon: 'Horus falcon', hippo: 'Blue hippo', eye: 'Eye of Horus', ring: 'Signet ring', chalice: 'Lotus chalice',
};

// טוענים הכול מראש, כדי שתמונה לא תקפוץ באמצע סיבוב
export function preload() {
  const names = [...Object.keys(NAMES).flatMap((n) => [n, `${n}-blur`]), 'coin', 'big', 'huge', 'legend', 'free', 'btn-stop',
    ...'0123456789c'].map((n) => (n.length === 1 ? `n-${n}` : n));
  return names.map((n) => {
    const img = new Image();
    img.src = art(n);
    return img;
  });
}
