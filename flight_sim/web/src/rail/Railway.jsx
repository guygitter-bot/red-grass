// סימולטור הרכבת: תפריט ונסיעה. נפתח ממסך הבחירה
import { useEffect, useState } from 'react';
import { isTouch, pickTier } from '../lib/quality.js';
import { LINES } from './lines.js';
import { freeRide, missionById } from './missions.js';
import { addStars, loadRail, nextMission, saveRail } from './store.js';
import Drive from './Drive.jsx';
import RailMenu from './RailMenu.jsx';

export default function Railway({ sound, setSound, quality, crashed, onBack }) {
  const [set, setSet] = useState(loadRail);
  const [m, setM] = useState(null);
  useEffect(() => {
    saveRail(set);
  }, [set]);
  const change = (p) => setSet((s) => ({ ...s, ...p }));
  const drive = () => setM(set.mode === 'free' ? freeRide({ ...set, stations: LINES[set.line].stations.map(([id]) => ({ id })) }) : missionById(set.mission));
  const menu = () => {
    // אחרי משימה שהצליחה, הבאה בתור כבר מסומנת
    setSet((s) => (m?.id && s.stars[m.id] ? { ...s, mission: nextMission(s, m.id) } : s));
    setM(null);
  };
  if (m) return <Drive m={m} sound={sound} setSound={setSound} tier={pickTier({ touch: isTouch(), crashed, pref: quality })} onEnd={(r) => setSet((s) => addStars(s, m.id, r.stars))} onMenu={menu} />;
  return <RailMenu set={set} change={change} onBack={onBack} onDrive={drive} />;
}
