import { useState } from 'react';

const Pic = ({ id, fade, onLoad }) => (
  <picture>
    <source media="(orientation: portrait)" srcSet={`img/${id}-tall.webp`} />
    <img src={`img/${id}-wide.webp`} alt="" onLoad={onLoad} className="absolute inset-0 h-full w-full object-cover object-top" style={fade ? { animation: 'art-in .45s ease-out' } : undefined} />
  </picture>
);

/** תמונת המטוס על כל המסך. בהחלפה התמונה הקודמת נשארת מתחת עד שהחדשה נטענת */
export default function PlaneArt({ id }) {
  const [shown, setShown] = useState(id);
  return (
    <div className="absolute inset-0" aria-hidden="true">
      <Pic key={shown} id={shown} />
      {shown !== id && <Pic key={id} id={id} fade onLoad={() => setTimeout(() => setShown(id), 460)} />}
    </div>
  );
}
