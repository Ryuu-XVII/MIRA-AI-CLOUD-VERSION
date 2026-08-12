import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useState } from "react";
import { Shell } from "@/components/mira/Shell";
import { PageHeading, Pane, Reveal } from "@/components/mira/primitives";

export const Route = createFileRoute("/system")({
  head: () => ({
    meta: [
      { title: "Mira — System Cognition" },
      { name: "description", content: "Tune Mira's perception range, logic depth, and processing priority." },
      { property: "og:title", content: "Mira — System Cognition" },
      { property: "og:description", content: "Tune Mira's perception range, logic depth, and processing priority." },
    ],
  }),
  component: SystemPage,
});

function SystemPage() {
  const [perception, setPerception] = useState(85);
  const [omniscience, setOmniscience] = useState(true);
  const [depth, setDepth] = useState<"Analytical" | "Abstract">("Analytical");
  const [priority, setPriority] = useState("Overdrive");

  return (
    <Shell>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeading
          eyebrow="Configuration Rite"
          title="System Cognition"
          blurb="Adjust how widely Mira perceives, how deeply she reasons, and how hard she pushes Gemini 3.5."
        />

        <Reveal delay={0.1}>
          <Pane>
            <p className="rune text-primary">Gemini Temperature & Perception</p>
            <p className="mt-2 text-sm text-secondary/80">Inference variance across generative parameters.</p>
            <div className="mt-6 flex items-center gap-4">
              <input
                type="range"
                min={0}
                max={100}
                value={perception}
                onChange={(e) => setPerception(Number(e.target.value))}
                className="h-1 w-full appearance-none rounded-full bg-surface-high accent-primary"
                style={{
                  background: `linear-gradient(90deg, var(--primary) ${perception}%, var(--surface-high) ${perception}%)`,
                }}
              />
              <span className="display w-16 text-right text-2xl text-primary">{perception}%</span>
            </div>
            <div className="mt-6 flex items-center justify-between rounded-xl border border-border/50 bg-surface-lowest/50 px-4 py-3">
              <span className="text-sm text-foreground">Raphael Persona Constraint</span>
              <button
                onClick={() => setOmniscience((v) => !v)}
                className={`relative h-6 w-11 rounded-full transition-colors duration-400 ${omniscience ? "bg-primary/40" : "bg-surface-high"}`}
                aria-label="Toggle persona constraint"
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 500, damping: 30 }}
                  className={`absolute top-0.5 size-5 rounded-full ${omniscience ? "left-[22px] bg-primary bloom" : "left-0.5 bg-secondary/60"}`}
                />
              </button>
            </div>
          </Pane>
        </Reveal>

        <Reveal delay={0.16}>
          <Pane>
            <p className="rune text-primary">Logic Mode</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {(["Analytical", "Abstract"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDepth(d)}
                  className={`relative overflow-hidden rounded-xl border px-4 py-6 text-left transition-all duration-500 ${
                    depth === d
                      ? "border-primary/60 bg-primary/10 bloom"
                      : "border-border/50 bg-surface-lowest/40 hover:border-primary/35"
                  }`}
                >
                  <span className="display text-lg text-foreground">{d}</span>
                  <p className="mt-1 text-xs text-secondary/70">
                    {d === "Analytical" ? "Precise deduction, Lord of Wisdom mode" : "Creative synthesis, freeform mode"}
                  </p>
                </button>
              ))}
            </div>
          </Pane>
        </Reveal>

        <Reveal delay={0.22}>
          <Pane>
            <p className="rune text-primary">Processing Priority</p>
            <div className="mt-5 flex rounded-xl border border-border/50 bg-surface-lowest/50 p-1">
              {["Balanced", "Overdrive"].map((p) => (
                <button
                  key={p}
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
                    priority === p ? "bg-primary/20 text-primary bloom" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </Pane>
        </Reveal>
      </div>
    </Shell>
  );
}
