import type { Pillar } from "@/lib/audit/types";

const PATHS: Record<Pillar, React.ReactNode> = {
  ai: <path d="M4 5h16v11H11l-4.5 4v-4H4zM12 7.6l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" />,
  seo: <path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.4 15.4 20.5 20.5" />,
  a11y: <path d="M12 6.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM4.5 8.6c5 1.4 10 1.4 15 0M12 9.7v4.6M12 14.3 8.6 21M12 14.3l3.4 6.7" />,
};

/** `at` places the icon inside another SVG (the dial). */
export function PillarIcon({ pillar, className, at }: { pillar: Pillar; className?: string; at?: { x: number; y: number; size: number } }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      {...(at ? { x: at.x - at.size / 2, y: at.y - at.size / 2, width: at.size, height: at.size } : {})}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[pillar]}
    </svg>
  );
}
