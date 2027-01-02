const PATHS = {
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3.6 6 3.6 9S15 18 12 21c-3-3-3.6-6-3.6-9S9 6 12 3z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L20 20",
  star: "M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z",
  rankings: "M5 20V11M12 20V5M19 20v-6M3 20h18",
  compare: "M4 5h6v14H4zM14 5h6v14h-6z",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.8v.2",
  trade: "M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4",
  save: "M12 4v11M7.5 11l4.5 4.500 4.500-4.500M5 19.500h14",
  link: "M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1",
  bot: "M6.5 8h11A2.5 2.5 0 0 1 20 10.500v6A2.5 2.5 0 0 1 17.500 19h-11A2.5 2.5 0 0 1 4 16.500v-6A2.5 2.5 0 0 1 6.500 8zM12 8V4.500M12 3.500v.1M9 12.500v1.500M15 12.500v1.500M2 12.500v2.500M22 12.500v2.500",
  chat: "M5 5h14a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 19 17h-7l-4.500 3.500V17H5a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 5 5zM8 9.500h8M8 12.700h5",
  briefcase: "M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2",
  close: "M6 6l12 12M18 6L6 18",
  pin: "M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21zM12 7.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z",
  economics: "M4 9l8-5 8 5H4zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16",
  markets: "M3 17l5-6 4 3 8-9M15 5h5v5",
  demographics: "M9 5a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 9 5zM3 19c0-3.3 2.6-5.5 6-5.5s6 2.2 6 5.5M16 5.3a3 3 0 0 1 0 5.8M17.5 13.8c2.1.6 3.5 2.4 3.5 5.2",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2V5zM17 9h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h4",
  crime: "M12 3l7.5 3v5.5c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6zM12 8v4.500M12 15.500v.1",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4",
  map: "M9 4L3 6.5v13L9 17l6 2.500 6-2.500v-13L15 6.500zM9 4v13M15 6.500v13",
  realestate: "M3.5 11.500L12 4.500l8.500 7M6 9.500V20h12V9.500M10 20v-5.500h4V20",
  history: "M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4M12 8v4.5l3 1.8",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  target: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v4M12 18v4M2 12h4M18 12h4M12 11.2v1.6",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4",
  moon: "M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z",
  turn: "M19 12a7 7 0 1 1-2.200-5.100M19 3.500V8h-4.500",
  up: "M6 15l6-6 6 6",
  full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  layers: "M12 4l9 4.5-9 4.5-9-4.5L12 4zM3 12.5l9 4.5 9-4.5M3 16.5L12 21l9-4.5",
  play: "M8 5.5v13l11-6.5-11-6.5z",
  pause: "M8 5v14M16 5v14",
  chart: "M4 4v16h16M7.5 14l3.5-4 3 2.5 5-6",
  down: "M6 9l6 6 6-6",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5", solid = false }: { name: IconName; className?: string; solid?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill={solid ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}
