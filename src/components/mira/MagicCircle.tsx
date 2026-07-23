export function MagicCircle({
  className = "",
  active = false,
}: {
  className?: string;
  active?: boolean;
}) {
  const spin = active ? "8s" : "30s";
  const spinRev = active ? "6s" : "20s";
  return (
    <svg
      viewBox="0 0 400 400"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <defs>
        <radialGradient id="mc-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="oklch(0.95 0.1 200)" stopOpacity={active ? 1 : 0.9} />
          <stop offset="60%" stopColor="oklch(0.6 0.2 220)" stopOpacity={active ? 0.6 : 0.4} />
          <stop offset="100%" stopColor="oklch(0.3 0.15 265)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r={active ? 80 : 60} fill="url(#mc-core)" className="animate-pulse-glow" />
      <g
        className="animate-rotate-slow"
        style={{ transformOrigin: "200px 200px", animationDuration: spin }}
      >
        <circle cx="200" cy="200" r="180" fill="none" stroke="oklch(0.82 0.16 200 / 0.5)" strokeWidth="1" strokeDasharray="4 8" />
        <circle cx="200" cy="200" r="160" fill="none" stroke="oklch(0.82 0.16 200 / 0.35)" strokeWidth="1" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI * 2) / 12;
          const x = 200 + Math.cos(a) * 160;
          const y = 200 + Math.sin(a) * 160;
          return <circle key={i} cx={x} cy={y} r={active ? 5 : 3} fill="oklch(0.85 0.15 90)" />;
        })}
      </g>
      <g
        className="animate-rotate-reverse"
        style={{ transformOrigin: "200px 200px", animationDuration: spinRev }}
      >
        <circle cx="200" cy="200" r="130" fill="none" stroke="oklch(0.85 0.15 90 / 0.5)" strokeWidth="1" strokeDasharray="2 4" />
        <polygon
          points="200,90 295,255 105,255"
          fill="none"
          stroke="oklch(0.82 0.16 200 / 0.6)"
          strokeWidth={active ? 1.8 : 1.2}
        />
        <polygon
          points="200,310 105,145 295,145"
          fill="none"
          stroke="oklch(0.85 0.15 90 / 0.5)"
          strokeWidth={active ? 1.8 : 1.2}
        />
      </g>
      <g
        className="animate-rotate-slow"
        style={{ transformOrigin: "200px 200px", animationDuration: spin, animationDirection: "reverse" }}
      >
        <circle cx="200" cy="200" r="100" fill="none" stroke="oklch(0.82 0.16 200 / 0.7)" strokeWidth="1" />
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i * Math.PI * 2) / 24;
          return (
            <line
              key={i}
              x1={200 + Math.cos(a) * 100}
              y1={200 + Math.sin(a) * 100}
              x2={200 + Math.cos(a) * 108}
              y2={200 + Math.sin(a) * 108}
              stroke="oklch(0.82 0.16 200 / 0.8)"
              strokeWidth="1"
            />
          );
        })}
      </g>
    </svg>
  );
}
