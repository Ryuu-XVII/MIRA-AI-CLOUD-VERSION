import { useEffect, useMemo, useState } from "react";

/** Ambient depth layer: grid veil, drifting starfield, parallax nebula bloom. */
export function Ambient() {
  const [p, setP] = useState({ x: 0, y: 0 });

  const stars = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        id: i,
        left: (i * 37.13) % 100,
        top: (i * 61.7) % 100,
        size: (i % 3) + 1,
        delay: (i % 11) * 0.42,
        depth: (i % 3) + 1,
      })),
    [],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setP({
        x: (e.clientX / window.innerWidth - 0.5) * 2,
        y: (e.clientY / window.innerHeight - 0.5) * 2,
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-surface" />
      <div
        className="grid-veil absolute inset-[-10%] opacity-60 transition-transform duration-700 ease-out"
        style={{ transform: `translate3d(${p.x * -14}px, ${p.y * -14}px, 0)` }}
      />
      <div
        className="absolute left-1/2 top-[-20%] h-[70vh] w-[70vw] -translate-x-1/2 rounded-full opacity-40 blur-3xl transition-transform duration-1000 ease-out"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--primary) 16%, transparent), transparent 65%)",
          transform: `translate3d(calc(-50% + ${p.x * 26}px), ${p.y * 20}px, 0)`,
        }}
      />
      <div
        className="absolute bottom-[-25%] right-[-10%] h-[60vh] w-[60vw] rounded-full opacity-30 blur-3xl transition-transform duration-1000 ease-out"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--tertiary) 18%, transparent), transparent 68%)",
          transform: `translate3d(${p.x * -22}px, ${p.y * -18}px, 0)`,
        }}
      />
      {stars.map((s) => (
        <span
          key={s.id}
          className="animate-twinkle absolute rounded-full bg-primary-bright"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            transform: `translate3d(${p.x * s.depth * -8}px, ${p.y * s.depth * -8}px, 0)`,
            transition: "transform 900ms ease-out",
          }}
        />
      ))}
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          background:
            "radial-gradient(120% 90% at 50% 0%, transparent 40%, color-mix(in oklab, var(--surface-lowest) 92%, transparent) 100%)",
        }}
      />
    </div>
  );
}
