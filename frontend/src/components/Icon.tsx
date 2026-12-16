/** Small stroke icon set used by the Obsidian UI. */
const PATHS: Record<string, string> = {
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  home: "M3 11l9-7 9 7M5 10v10h14V10",
  funnel: "M3 4h18l-7 9v6l-4 2v-8z",
  ledger: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  plus: "M12 5v14M5 12h14",
  chevron: "M6 9l6 6 6-6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  phone:
    "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  chat: "M4 20l1.4-4A8 8 0 1120 12a8 8 0 01-11.6 7.1z",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  warn: "M12 3l10 18H2zM12 10v4M12 17.5v.5",
  pin: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  building: "M4 21V8l8-5 8 5v13M9 21v-6h6v6M3 21h18",
};

export default function Icon({
  name,
  size = 16,
  className,
}: {
  name: keyof typeof PATHS | string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name] || ""} />
    </svg>
  );
}
