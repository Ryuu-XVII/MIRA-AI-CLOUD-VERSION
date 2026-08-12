import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Shell } from "@/components/mira/Shell";
import { PageHeading, Pane, Reveal, Typewriter } from "@/components/mira/primitives";
import { useMiraAI, Msg } from "@/hooks/useMiraAI";
import { useState } from "react";

export const Route = createFileRoute("/cognition")({
  head: () => ({
    meta: [
      { title: "Mira — Cognition" },
      { name: "description", content: "Watch Mira reason: thought chains, inference branches, and live synthesis." },
      { property: "og:title", content: "Mira — Cognition" },
      { property: "og:description", content: "Thought chains, inference branches, and live synthesis inside Mira." },
    ],
  }),
  component: CognitionPage,
});

function CognitionPage() {
  const [messages, setMessages] = useState<Msg[]>([]);

  // Removed useMiraAI duplicate instance

  const lastSageMessage = [...messages].reverse().find((m) => m.from === "sage");

  return (
    <Shell>
      <div className="mx-auto max-w-5xl">
        <PageHeading
          eyebrow="Reasoning Field"
          title="Cognition"
          blurb="Every inference Mira makes is visible: the framing, the recall, the contradiction, and the resolution."
        />

        <Reveal delay={0.15} className="mt-12">
          <Pane interactive={false}>
            <p className="rune text-primary">Live Response Stream</p>
            <p className="mt-4 text-lg leading-relaxed text-foreground">
              {lastSageMessage ? (
                <Typewriter text={lastSageMessage.text} speed={18} caret />
              ) : (
                <span className="rune text-muted-foreground">《 Awaiting Master query to generate real-time thought stream... 》</span>
              )}
            </p>
          </Pane>
        </Reveal>

        {lastSageMessage?.analysis && (
          <div className="mt-8 space-y-4">
            {lastSageMessage.analysis.map((stepText, i) => (
              <Reveal key={i} delay={i * 0.08}>
                <Pane className="flex items-start gap-5">
                  <span className="relative grid size-9 shrink-0 place-items-center rounded-full border border-primary/50 text-primary">
                    <motion.span
                      className="absolute inset-0 rounded-full border border-primary/40"
                      animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
                      transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.3 }}
                    />
                    <span className="rune text-[0.6rem]">{i + 1}</span>
                  </span>
                  <div>
                    <p className="rune text-muted-foreground">Analytical Step {i + 1}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary/85">{stepText}</p>
                  </div>
                </Pane>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
