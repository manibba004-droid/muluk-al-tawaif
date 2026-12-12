/**
 * Custom heavy-stroke medieval SVG icons (zero emoji, zero assets).
 * Unified 24x24 grid, currentColor, 2.2px strokes.
 */
export type MedievalIconName =
  | 'dinar' | 'scimitars' | 'astrolabe' | 'qalam' | 'citadel' | 'hourglass'
  | 'banner' | 'scales' | 'waxSeal' | 'crown' | 'dagger' | 'star8' | 'menu'
  | 'pause' | 'play' | 'step' | 'sound' | 'mute' | 'close' | 'heart';

const PATHS: Record<MedievalIconName, React.ReactNode> = {
  dinar: (<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" />
    <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" /></>),
  scimitars: (<><path d="M4 4c6 1 11 6 13 13l3 3M20 4C14 5 9 10 7 17l-3 3" />
    <path d="M4 8l4-4M20 8l-4-4" /></>),
  astrolabe: (<><circle cx="12" cy="13" r="8" /><circle cx="12" cy="13" r="3.5" />
    <path d="M12 2v3M5 13h14M12 5v16" /></>),
  qalam: (<><path d="M19 3C12 5 6 11 4 20l3-1C9 13 14 8 20 5z" />
    <path d="M4 20c3-6 8-11 14-14" /></>),
  citadel: (<><path d="M5 21V9l3-2V4h3v3h2V4h3v3l3 2v12z" />
    <path d="M10 21v-5a2 2 0 0 1 4 0v5" /></>),
  hourglass: (<><path d="M6 3h12M6 21h12M7 3c0 6 10 6 10 9S7 15 7 21M17 3c0 6-10 6-10 9s10 3 10 9" /></>),
  banner: (<><path d="M6 22V3" /><path d="M6 4h12l-3 4 3 4H6" />
    <path d="M13 6.5a2.2 2.2 0 1 0 0 3 2.8 2.8 0 1 1 0-3z" /></>),
  scales: (<><path d="M12 3v18M6 21h12M12 6H5m7 0h7" />
    <path d="M5 6l-2.5 6a3.5 3.5 0 0 0 5 0zM19 6l-2.5 6a3.5 3.5 0 0 0 5 0z" /></>),
  waxSeal: (<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4.8" />
    <path d="M12 8.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.3-2.3 1.3.5-2.5-1.8-1.7 2.5-.3z" /></>),
  crown: (<><path d="M3 18l-1-9 6 4 4-7 4 7 6-4-1 9z" /><path d="M3 21h18" /></>),
  dagger: (<><path d="M5 19L16 8M14 4l6 6-8 2-2-8z" /><path d="M4 16l4 4" /></>),
  star8: (<><path d="M12 2l2.4 5.2L20 5l-2.2 5.6L23 12l-5.2 1.4L20 19l-5.6-2.2L12 22l-2.4-5.2L4 19l2.2-5.6L1 12l5.2-1.4L4 5l5.6 2.2z" /></>),
  menu: (<><path d="M4 6h16M4 12h16M4 18h16" /></>),
  pause: (<><path d="M8 5v14M16 5v14" /></>),
  play: (<><path d="M7 4l13 8-13 8z" /></>),
  step: (<><path d="M5 4l9 8-9 8zM17 4v16" /></>),
  sound: (<><path d="M4 10v4h4l6 5V5l-6 5z" /><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11" /></>),
  mute: (<><path d="M4 10v4h4l6 5V5l-6 5z" /><path d="M17 9l5 6M22 9l-5 6" /></>),
  close: (<><path d="M5 5l14 14M19 5L5 19" /></>),
  heart: (<><path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z" /></>),
};

export function MedievalIcon({ name, size = 18 }: { name: MedievalIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" className="medievalIcon">
      {PATHS[name]}
    </svg>
  );
}
