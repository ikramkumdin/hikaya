/** Small line icons used across the library and the new-trip steps. */
const P: Record<string, React.ReactNode> = {
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  pin: <><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  play: <path d="M8 5.5v13l10-6.5z" fill="currentColor" />,
  book: <><path d="M3.5 5.5c3-1 5.5-.8 8.5 1v13c-3-1.8-5.5-2-8.5-1zM20.5 5.5c-3-1-5.5-.8-8.5 1v13c3-1.8 5.5-2 8.5-1z" /></>,
  pen: <><path d="M4 20l4.5-1L19 8.5a2.1 2.1 0 0 0-3-3L5.5 16 4 20z" /><path d="M14.5 7l2.5 2.5" /></>,
  star: <path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />,
  dots: <><circle cx="12" cy="5.5" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="18.5" r="1.6" fill="currentColor" /></>,
  eye: <><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  bookmark: <path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" />,
  mountain: <path d="M2 19l6.5-9 4 5.5 2.5-3.5L22 19zM8.5 10l2 2.8M15 12l1.6 2.2" />,
  feather: <><path d="M20 4c-7 0-13 5-13 12v4" /><path d="M20 4c0 7-5 12-12 12M10 13h6M12 10h5" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
};
export function Ic({ n, size = 18, className }: { n: keyof typeof P | string; size?: number; className?: string }) {
  return (
    <svg className={`ic ${className ?? ''}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[n]}
    </svg>
  );
}

/** The dark green wave with a gold edge that closes the page, like a horizon. */
export function Wave() {
  return (
    <svg className="wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40 C 360 0, 720 70, 1080 34 S 1440 22, 1440 22 V90 H0z" fill="#1D402E" />
      <path d="M0 40 C 360 0, 720 70, 1080 34 S 1440 22, 1440 22" fill="none" stroke="#D9A75B" strokeWidth="3" />
    </svg>
  );
}
