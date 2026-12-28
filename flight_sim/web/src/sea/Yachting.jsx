// סימולטור היאכטה: מפה והפלגה. נפתח ממסך הבחירה, וגם מהמפרשית הקטנה שבחלון של תא הטייס
import { useEffect, useState } from 'react';
import { isTouch, pickTier } from '../lib/quality.js';
import { LESSONS } from './voyage.js';
import { addResult, loadYacht, saveYacht } from './store.js';
import Sail from './Sail.jsx';
import SeaMenu from './SeaMenu.jsx';

export default function Yachting({ sound, setSound, quality, crashed, onBack }) {
  const [set, setSet] = useState(loadYacht);
  const [out, setOut] = useState(false);
  useEffect(() => {
    saveYacht(set);
  }, [set]);
  const change = (p) => setSet((s) => {
    const n = { ...s, ...p };
    if (n.from === n.to) n.to = p.from ? 'limassol' : n.to;
    return n;
  });
  const menu = () => {
    // אחרי שיעור שהצליח, הבא בתור כבר מסומן
    setSet((s) => {
      const next = LESSONS.find((l) => !s.lessons[l.id]);
      return s.mode === 'lesson' && s.lessons[s.lesson] && next ? { ...s, lesson: next.id } : s;
    });
    setOut(false);
  };
  if (out) return <Sail set={set} sound={sound} setSound={setSound} tier={pickTier({ touch: isTouch(), crashed, pref: quality })} onEnd={(r) => setSet((s) => addResult(s, s.mode, r))} onMenu={menu} />;
  return <SeaMenu set={set} change={change} onBack={onBack} onSail={() => setOut(true)} />;
}
