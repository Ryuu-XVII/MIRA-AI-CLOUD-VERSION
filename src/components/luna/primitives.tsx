import { motion, useInView, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/* ---------- Scroll reveal ---------- */

export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-12% 0px" });

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y, filter: "blur(6px)" }}
      animate={inView ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 0, y, filter: "blur(6px)" }}
      transition={{ duration: 0.85, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* ---------- Glass pane with pointer-tracked gold sheen ---------- */

export function Pane({
  children,
  className,
  interactive = true,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 50, y: 0, on: false });

  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        if (!interactive || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        setPos({
          x: ((e.clientX - r.left) / r.width) * 100,
          y: ((e.clientY - r.top) / r.height) * 100,
          on: true,
        });
      }}
      onPointerLeave={() => setPos((p) => ({ ...p, on: false }))}
      className={cn(
        "glass relative overflow-hidden p-6",
        interactive && "glass-hover",
        className,
      )}
    >
      {interactive && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: pos.on ? 1 : 0,
            background: `radial-gradient(420px circle at ${pos.x}% ${pos.y}%, color-mix(in oklab, var(--primary) 9%, transparent), transparent 65%)`,
          }}
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}

/* ---------- Section / page heading ---------- */

export function PageHeading({
  eyebrow,
  title,
  blurb,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  blurb?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("relative", align === "center" ? "text-center" : "text-left")}>
      <motion.p
        className="rune text-primary"
        initial={{ opacity: 0, letterSpacing: "0.6em" }}
        animate={{ opacity: 1, letterSpacing: "0.18em" }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      >
        {eyebrow}
      </motion.p>
      <motion.h1
        className="display mt-3 text-4xl font-bold text-foreground md:text-5xl"
        initial={{ opacity: 0, y: 18, filter: "blur(10px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 1, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      >
        {title}
      </motion.h1>
      {blurb && (
        <motion.p
          className={cn(
            "mt-4 text-base text-secondary/80",
            align === "center" ? "mx-auto max-w-2xl" : "max-w-2xl",
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0.24 }}
        >
          {blurb}
        </motion.p>
      )}
    </div>
  );
}

/* ---------- Animated numeric counter ---------- */

export function Counter({
  value,
  decimals = 0,
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 60, damping: 20 });
  const text = useTransform(spring, (v) => v.toFixed(decimals) + suffix);

  useEffect(() => {
    if (inView) mv.set(value);
  }, [inView, mv, value]);

  return (
    <span ref={ref} className={className}>
      <motion.span>{text}</motion.span>
    </span>
  );
}

/* ---------- Meter bar ---------- */

export function Meter({ value, label, readout }: { value: number; label: string; readout: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  return (
    <div ref={ref}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-foreground">{label}</span>
        <span className="rune text-primary">{readout}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-high">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-primary-container to-primary-bright"
          initial={{ width: 0 }}
          animate={{ width: inView ? `${value}%` : 0 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          style={{ boxShadow: "var(--glow-gold)" }}
        />
      </div>
    </div>
  );
}

/* ---------- Chip ---------- */

export function Chip({
  children,
  active = false,
  onClick,
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        "rune inline-flex items-center rounded-xl border px-3 py-1.5 transition-all duration-400",
        active
          ? "border-primary/70 bg-primary/10 text-primary bloom"
          : "border-border/60 bg-surface-container/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      {children}
    </Tag>
  );
}

/* ---------- Typewriter ---------- */

export function Typewriter({
  text,
  speed = 22,
  delay = 0,
  className,
  caret = false,
}: {
  text: string;
  speed?: number;
  delay?: number;
  className?: string;
  caret?: boolean;
}) {
  const [shown, setShown] = useState("");

  useEffect(() => {
    setShown("");
    let i = 0;
    let interval: ReturnType<typeof setInterval>;
    const start = setTimeout(() => {
      interval = setInterval(() => {
        i += 1;
        setShown(text.slice(0, i));
        if (i >= text.length) clearInterval(interval);
      }, speed);
    }, delay);
    return () => {
      clearTimeout(start);
      clearInterval(interval);
    };
  }, [text, speed, delay]);

  return (
    <span className={className}>
      {shown}
      {caret && shown.length < text.length && <span className="animate-caret">▌</span>}
    </span>
  );
}
