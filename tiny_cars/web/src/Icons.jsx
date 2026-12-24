export function Star({ on }) {
  return (
    <svg className={on ? 'star on' : 'star'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" />
    </svg>
  );
}
export function Heart({ on }) {
  return (
    <svg className={on ? 'heart on' : 'heart'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20.5C5 15.8 2.8 12.3 2.8 8.9 2.8 6 5 4 7.5 4c1.900 0 3.5 1 4.5 2.700C13 5 14.6 4 16.5 4 19 4 21.2 6 21.2 8.900c0 3.4-2.2 6.9-9.2 11.600z" />
    </svg>
  );
}
const P = {
  close: <path d="M6 6l12 12M18 6L6 18" />,
  gift: <><rect x="4" y="11" width="16" height="9.500" rx="1.500" /><path d="M3 7.500h18V11H3zM12 7.500v13M12 7.500C9 7.500 7 6.500 7 5s2.500-2.500 5 2.500C14.500 2.500 17 3.500 17 5s-2 2.500-5 2.500z" /></>,
  cup: <><path d="M7 4h10v5a5 5 0 0 1-10 0zM12 14v4M8 20.500h8M7 5.500H4c0 3 1 5 3.500 5M17 5.500h3c0 3-1 5-3.500 5" /></>,
  flag: <path d="M6 21V4h12l-3 4 3 4H6" />,
  pause: <path d="M8 5v14M16 5v14" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  sound: <><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" /><path d="M15.500 9a4.300 4.3 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" /><path d="M16 9.500l5 5M21 9.500l-5 5" /></>,
  paint: <><path d="M4 5h12v5H4zM16 7h4v5h-9v3" /><rect x="9" y="15" width="4" height="6" rx="1" /></>,
  finger: <><path d="M9 12V5.500a1.500 1.5 0 0 1 3 0V11l5 1.200c1.300.3 2 1.2 1.8 2.600L18 20h-7l-4-5c-.8-1.2.6-2.5 1.8-1.700z" /><path d="M5 4L2.500 6.5 5 9M16 4l2.500 2.500L16 9" /></>,
};
export function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {P[name]}
    </svg>
  );
}
