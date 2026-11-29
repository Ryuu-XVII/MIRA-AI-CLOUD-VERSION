import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Shell } from "@/components/luna/Shell";
import { Chip, PageHeading, Pane, Reveal } from "@/components/luna/primitives";
import { useLunaAI, Msg } from "@/hooks/useLunaAI";

export const Route = createFileRoute("/archives")({
  head: () => ({
    meta: [
      { title: "Luna — Wisdom Records" },
      { name: "description", content: "Browse stored conversation fragments and analysis records." },
      { property: "og:title", content: "Luna — Wisdom Records" },
      { property: "og:description", content: "Browse stored conversation fragments and analysis records." },
    ],
  }),
  component: ArchivesPage,
});

function ArchivesPage() {
  const [q, setQ] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);

  // Removed useLunaAI duplicate instance

  const filtered = useMemo(() => {
    return messages.filter((m) =>
      q.trim() === "" ? true : m.text.toLowerCase().includes(q.toLowerCase())
    );
  }, [q, messages]);

  return (
    <Shell>
      <div className="mx-auto max-w-6xl">
        <PageHeading
          eyebrow="Firestore Memory Fragments"
          title="Wisdom Records"
          blurb="Every query, analysis, and response stored in the persistent database."
        />

        <Reveal delay={0.12} className="mt-10">
          <div className="relative w-full max-w-md mx-auto">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search recorded fragments..."
              className="rune w-full rounded-xl border border-border/60 bg-surface-container/60 py-2.5 pl-9 pr-3 text-foreground placeholder:text-muted-foreground/70 transition-colors duration-300 focus:border-primary/60 focus:outline-none"
            />
          </div>
        </Reveal>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.length === 0 ? (
            <div className="col-span-full text-center py-12">
              <p className="rune text-muted-foreground">《 No matching fragments found in memory. 》</p>
            </div>
          ) : (
            filtered.map((m, i) => (
              <motion.div
                key={m.id || i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: i * 0.05 }}
              >
                <Pane className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rune text-[0.6rem] text-muted-foreground">FRAG-00{i + 1}</span>
                      <span className="rune text-[0.6rem] text-primary">{m.from.toUpperCase()}</span>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-secondary/90">{m.text}</p>
                    {m.analysis && (
                      <div className="mt-4 space-y-1 rounded-lg border border-primary/20 bg-surface-lowest/60 p-2.5">
                        {m.analysis.map((line, idx) => (
                          <p key={idx} className="rune text-[0.6rem] text-primary/90">• {line}</p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-4 pt-3 border-t border-border/40 flex justify-between items-center">
                    <span className="rune text-[0.55rem] text-muted-foreground">Status: VERIFIED</span>
                    <Chip active>{m.from}</Chip>
                  </div>
                </Pane>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </Shell>
  );
}
