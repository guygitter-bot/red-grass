// המשימות של הרכבת. המשחק (game.js) מבצע את tasks לפי הסדר.
// stop: לעצור בתחנה (by = כמה שניות יש מהיציאה) · red: רמזור אדום שמתחלף אחרי עצירה · block: מכשול שרואים ממרחק see
// couple: להתחבר לקרונות שעומדים ב-s · back: לנסוע לאחור עד s
export const MISSIONS = [
  { id: 'first', name: 'הנסיעה הראשונה', text: 'מתל אביב להרצליה, לאורך הים. עוצרים בדיוק לפני השלט שבקצה הרציף', line: 'coast', train: 'express', time: 'morning', from: 'telaviv', tasks: [{ k: 'stop', at: 'herzliya' }] },
  { id: 'clock', name: 'בדיוק בזמן', text: 'שתי תחנות עם שעון. לא לאחר, וגם לא לעבור את המהירות המותרת', line: 'coast', train: 'express', time: 'noon', from: 'herzliya', tasks: [{ k: 'stop', at: 'netanya', by: 190 }, { k: 'stop', at: 'haifa', by: 245 }] },
  { id: 'cows', name: 'פרות על המסילה', text: 'נסיעה רגועה בעמק, עד שמישהי חוצה את המסילה. לבלום בזמן ולצפור', line: 'valley', train: 'diesel', time: 'morning', from: 'yehoshua', tasks: [{ k: 'block', what: 'cows', s: 2850, see: 620 }, { k: 'stop', at: 'afula' }] },
  { id: 'fog', name: 'רמזורים בערפל', text: 'רואים רק מעט קדימה, והרמזורים מחליטים. צהוב מאט, אדום עוצר', line: 'coast', train: 'express', time: 'morning', fog: 1, from: 'netanya', tasks: [{ k: 'red', s: 10300, hold: 6 }, { k: 'red', s: 12500, hold: 8 }, { k: 'stop', at: 'haifa' }] },
  { id: 'shunt', name: 'לחבר קרונות', text: 'מתקרבים לאט לקרונות, מתחברים בעדינות, ומושכים אותם לאחור', line: 'coast', train: 'shunter', time: 'sunset', s: 13100, tasks: [{ k: 'couple', s: 13420, cars: ['box', 'tank', 'box', 'flat'], t: 240 }, { k: 'back', s: 13180 }] },
  { id: 'steam', name: 'קטר הקיטור', text: 'הרכבת הישנה של העמק. מוסיפים פחם כדי שיהיה לחץ בדוד, ומתחילים לאט', line: 'valley', train: 'steam', time: 'sunset', from: 'afula', tasks: [{ k: 'stop', at: 'beitshean' }] },
  { id: 'freight', name: 'משא כבד להר', text: 'יותר מאלף טון בעלייה, על פסים רטובים. כשהגלגלים מחליקים, מוסיפים חול', line: 'hills', train: 'freight', time: 'noon', rain: 0.55, from: 'lod', tasks: [{ k: 'stop', at: 'shaar' }] },
  { id: 'storm', name: 'לילה סוער', text: 'גשם, מנהרות ועץ שנפל על המסילה. הבלימה ארוכה יותר כשרטוב', line: 'hills', train: 'express', time: 'night', rain: 1, from: 'shaar', tasks: [{ k: 'block', what: 'tree', s: 9040, see: 740 }, { k: 'stop', at: 'jerusalem' }] },
  { id: 'rescue', name: 'רכבת תקועה', text: 'רכבת נוסעים נתקעה על הגשר. מתחברים אליה ודוחפים אותה עד ירושלים', line: 'hills', train: 'shunter', power: 3.2, time: 'sunset', s: 8420, tasks: [{ k: 'couple', s: 9450, cars: ['coach', 'coach', 'coach'], t: 150 }, { k: 'stop', at: 'jerusalem' }] },
];
export const missionById = (id) => MISSIONS.find((m) => m.id === id);
/** נסיעה חופשית: כל תחנות הקו, בלי ניקוד */
export function freeRide({ line, train, time, stations }) {
  return { id: null, free: true, name: 'נסיעה חופשית', line, train, time, from: stations[0].id, tasks: stations.slice(1).map((s) => ({ k: 'stop', at: s.id })) };
}
