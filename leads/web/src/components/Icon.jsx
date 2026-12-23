// סט אייקונים אחד משלנו: קו 1.9, קצוות עגולים
const P = {
  queue: 'M6 5h12a3 3 0 0 1 3 3v1.500a2.500 2.500 0 0 0 0 5V16a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-1.500a2.500 2.500 0 0 0 0-5V8a3 3 0 0 1 3-3zM9.500 9.500v5M14.500 9.500v5',
  leads: 'M4 6h16M4 12h16M4 18h10',
  forms: 'M8 3h6l5 5v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM14 3.500V8h4.500M9 13h6M9 17h4',
  reports: 'M6 20v-6M12 20V4M18 20v-10',
  more: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  phone: 'M6 3h4l1.5 5L9 10a12 12 0 0 0 5 5l2-2.5 5 1.5v4c0 1.5-1 3-3 3C10 21 3 14 3 6c0-2 1.5-3 3-3z',
  chat: 'M4 20l1.3-4A8 8 0 1 1 8.5 18.800zM9 10h6M9 13h4',
  mail: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3.500 7.500l8.500 6 8.500-6',
  back: 'M9 5l7 7-7 7',
  next: 'M15 5l-7 7 7 7',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 13l4 4L19 7',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.500L21 21',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  copy: 'M11 9h6a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM4.500 15A3 3 0 0 1 4 13V7a3 3 0 0 1 3-3h6a3 3 0 0 1 2 .500',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  board: 'M4 4h4.500v16H4zM10 4h4.500v11H10zM16 4h4v7h-4z',
  filter: 'M4 6h16M7 12h10M10 18h4',
  excel: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  out: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
};

export default function Icon({ name, size = 22, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}
