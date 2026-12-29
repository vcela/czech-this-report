import type { Pillar } from "@/lib/audit/types";
import { PillarIcon } from "../PillarIcon";

export const PILLARS: Pillar[] = ["ai", "seo", "a11y"];

/** Same limits as bandOf() in lib/audit/score.ts, which client code shouldn't pull in. */
export const bandOf = (score: number) => (score < 40 ? "red" : score < 70 ? "orange" : "green");
export const BAND_TEXT = { red: "text-score-red", orange: "text-score-orange", green: "text-score-green" } as const;

const ARC = 108; // degrees of one arc; the rest of its third is the gap
const start = (i: number) => i * 120 + (120 - ARC) / 2 - 90;

/**
 * The report's signature: one dial, three arcs, one per area. In `scan` mode there
 * are no scores yet, arcs fill as their checks really finish.
 */
export function Dial({
  scores,
  overall,
  label,
  scan,
  className = "w-56",
}: {
  scores?: Record<Pillar, number>;
  overall?: number;
  label: string;
  scan?: { done: Pillar[] };
  className?: string;
}) {
  return (
    <div className={`relative aspect-square shrink-0 ${className}`} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
        {PILLARS.map((p, i) => {
          const value = scan ? (scan.done.includes(p) ? 100 : 0) : (scores?.[p] ?? 0);
          const mid = ((i * 120 - 30) * Math.PI) / 180;
          return (
            <g key={p}>
              <circle cx="100" cy="100" r="88" fill="none" stroke="var(--border)" strokeWidth="16" pathLength="360" strokeDasharray={`${ARC} 360`} transform={`rotate(${start(i)} 100 100)`} />
              {value > 0 && (
                <circle
                  key={scan ? "scan" : "score"}
                  className={`dial-arc ${scan ? "text-accent" : BAND_TEXT[bandOf(value)]}`}
                  style={{ animationDelay: scan ? "0ms" : `${i * 140}ms` }}
                  cx="100" cy="100" r="88" fill="none" stroke="currentColor" strokeWidth="16"
                  pathLength="360"
                  strokeDasharray={`${(ARC * value) / 100} 360`}
                  transform={`rotate(${start(i)} 100 100)`}
                />
              )}
              <PillarIcon pillar={p} className="text-muted" at={{ x: 100 + 64 * Math.cos(mid), y: 100 + 64 * Math.sin(mid), size: 17 }} />
            </g>
          );
        })}
        {scan && <path className="dial-hand text-brand" d="M100 100 L100 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />}
        {scan && <circle cx="100" cy="100" r="7" className="text-brand" fill="currentColor" />}
      </svg>
      {!scan && overall !== undefined && (
        <span className="absolute inset-0 flex items-center justify-center text-[3.25em] font-bold leading-none tracking-tight" aria-hidden="true">
          <span className="dial-num" style={{ "--n": overall } as React.CSSProperties} />
        </span>
      )}
    </div>
  );
}
