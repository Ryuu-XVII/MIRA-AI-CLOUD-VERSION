import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** The Mira sigil: nested seed-of-life geometry with an infinity glyph core. */
export function MiraSigil({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden>
      <circle cx="32" cy="32" r="29" stroke="currentColor" strokeOpacity="0.45" />
      <circle cx="32" cy="32" r="21" stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 5" />
      {[
        [41, 32],
        [36.5, 39.794],
        [27.5, 39.794],
        [23, 32],
        [27.5, 24.206],
        [36.5, 24.206],
      ].map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="9"
          stroke="currentColor"
          strokeOpacity="0.35"
        />
      ))}
      <path
        d="M24 32c0-4 3-6 5.5-4S33 32 32 34s-3 4-5.5 2S24 32 24 32Zm16 0c0-4-3-6-5.5-4S31 32 32 34s3 4 5.5 2S40 32 40 32Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

const TICKS: number[][] = [[92.0, 50.0, 98.0, 50.0], [86.373, 71.0, 91.569, 74.0], [71.0, 86.373, 74.0, 91.569], [50.0, 92.0, 50.0, 98.0], [29.0, 86.373, 26.0, 91.569], [13.627, 71.0, 8.431, 74.0], [8.0, 50.0, 2.0, 50.0], [13.627, 29.0, 8.431, 26.0], [29.0, 13.627, 26.0, 8.431], [50.0, 8.0, 50.0, 2.0], [71.0, 13.627, 74.0, 8.431], [86.373, 29.0, 91.569, 26.0]];

/** Animated cognition core — counter-rotating rings, orbiting nodes, bloom pulse. */
export function SacredCore({
  size = 340,
  label = "CORE ACTIVE",
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  const orbits = [
    { r: 44, count: 3, dur: 18 },
    { r: 34, count: 6, dur: 26 },
  ];

  return (
    <div
      className={cn("relative grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <div
        className="animate-breathe absolute inset-[12%] rounded-full blur-2xl"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--primary) 34%, transparent), transparent 70%)",
        }}
      />

      <svg viewBox="0 0 100 100" className="animate-spin-slow absolute inset-0 text-primary/45">
        <circle cx="50" cy="50" r="48" stroke="currentColor" fill="none" strokeWidth="0.4" />
        <circle
          cx="50"
          cy="50"
          r="42"
          stroke="currentColor"
          fill="none"
          strokeWidth="0.35"
          strokeDasharray="1 4"
        />
        {TICKS.map((t, i) => (
          <line
            key={i}
            x1={t[0]}
            y1={t[1]}
            x2={t[2]}
            y2={t[3]}
            stroke="currentColor"
            strokeWidth="0.5"
          />
        ))}
      </svg>

      <svg viewBox="0 0 100 100" className="animate-spin-rev absolute inset-[8%] text-primary/35">
        <polygon points="50,8 86,71 14,71" stroke="currentColor" fill="none" strokeWidth="0.4" />
        <polygon points="50,92 14,29 86,29" stroke="currentColor" fill="none" strokeWidth="0.4" />
        <circle cx="50" cy="50" r="30" stroke="currentColor" fill="none" strokeWidth="0.3" />
      </svg>

      {orbits.map((o, oi) => (
        <motion.div
          key={oi}
          className="absolute inset-0"
          animate={{ rotate: oi % 2 ? -360 : 360 }}
          transition={{ duration: o.dur, repeat: Infinity, ease: "linear" }}
        >
          {Array.from({ length: o.count }, (_, i) => {
            const a = ((i * 360) / o.count) * (Math.PI / 180);
            return (
              <span
                key={i}
                className="bloom absolute h-1.5 w-1.5 rounded-full bg-primary-bright"
                style={{
                  left: `calc(50% + ${((o.r * Math.cos(a) * 1000) | 0) / 1000}% - 3px)`,
                  top: `calc(50% + ${((o.r * Math.sin(a) * 1000) | 0) / 1000}% - 3px)`,
                }}
              />
            );
          })}
        </motion.div>
      ))}

      <div className="relative grid place-items-center">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          className="grid place-items-center"
        >
          <span
            className="display text-bloom select-none text-primary"
            style={{ fontSize: size * 0.28, lineHeight: 1 }}
          >
            ∞
          </span>
        </motion.div>
        <p className="rune mt-3 text-primary/80">{label}</p>
      </div>
    </div>
  );
}
