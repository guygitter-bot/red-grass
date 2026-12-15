// סט אייקונים אחד, קו דק 1.5 – כמו בחנויות אופנה
const PATHS = {
  home: 'M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z',
  hanger: 'M12 7.2a2.2 2.2 0 1 1 2.2 2.2c-1.2 0-2.2.7-2.2 1.9v.5m0 0-8.3 5.6c-.8.6-.4 1.8.6 1.8h15.4c1 0 1.4-1.2.6-1.8z',
  plus: 'M12 5v14M5 12h14',
  sparkle: 'M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5zM18.5 15.5c.3 1.7 1.1 2.5 2.5 2.7-1.4.3-2.2 1.1-2.5 2.8-.3-1.7-1.1-2.5-2.5-2.8 1.4-.2 2.2-1 2.5-2.7z',
  looks: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18M15.5 9.5h.01',
  rotate: 'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
  flip: 'M12 3v18M9 7 4 17h5zM15 7l5 10h-5z',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M9 5l7 7-7 7',
  bookmark: 'M6.5 4h11v16l-5.5-4-5.5 4z',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  wand: 'M4 20 15 9M13.5 4.5v2M17.5 8.5h2M16.5 5.5l1.5-1.5M10 4.5l.01 0M19.5 13l.01 0M14 7l3 3',
  refresh: 'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
  merge: 'M7 4v4a5 5 0 0 0 5 5 5 5 0 0 1 5 5v2M17 4v4a5 5 0 0 1-5 5M14 18l3 3 3-3',
};

export default function Icon({ name, size = 22, filled = false, className = '', title }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      <path d={PATHS[name]} />
    </svg>
  );
}
