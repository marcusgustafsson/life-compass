const paths = {
  heart:
    'M12 21 3.8 12.6C-1 7.5 5.8 1.6 10 5.3L12 7.3 14 5.3C18.2 1.6 25 7.5 20.2 12.6Z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.35',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6C12.5 12.2 12 13 12 14 M12 17v.2',
  food: 'M4 3v5a3 3 0 0 0 6 0V3 M7 3v18 M19 21V3c-3 1-4 5-4 10h4',
  compass: 'm16 8-3 5-5 3 3-5 5-3 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  home: 'm3 10 9-7 9 7 M5 9v12h14V9 M9 21v-8h6v8',
  connection: 'M8 12h8 M9 7V3 M15 7V3 M6 7h12v4a6 6 0 0 1-12 0V7 M12 17v4',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  people:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87',
  wheel:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 3v18 M3 12h18 M6 6l12 12 M6 18 18 6',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M7 3v4 M17 3v4 M3 11h18',
  goal: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 12h.01',
  tasks: 'm3 6 2 2 4-4 M12 6h9 m-18 8 2 2 4-4 M12 14h9 M12 21h9',
  project:
    'M3 7V5a2 2 0 0 1 2-2h5l2 4h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  finance: 'M3 6h16v15H3V6Z M3 6V3h14 M15 11h6v5h-6z',
  repeat:
    'm17 2 4 4-4 4 M3 11V8a2 2 0 0 1 2-2h16 M7 22l-4-4 4-4 M21 13v3a2 2 0 0 1-2 2H3',
  shared: 'M21 11a8 8 0 0 1-8 8H7l-4 3V11a9 9 0 0 1 18 0Z M8 10h8 M8 14h5',
  arrow: 'M4 12h16 m-6-6 6 6-6 6',
  lock: 'M5 10h14v11H5z M8 10V6a4 4 0 0 1 8 0v4',
} as const;
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
