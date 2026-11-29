import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowUpRight, Send, Sparkles, Mic, MicOff, User, Bot, Volume2 } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/luna/Shell";
import { SacredCore } from "@/components/luna/SacredCore";
import { Counter, Meter, Pane, Reveal } from "@/components/luna/primitives";
import { useLunaAI, Msg } from "@/hooks/useLunaAI";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Luna · Lord of Wisdom" },
      {
        name: "description",
        content:
          "Luna's Insight core: live cognition stream, query matrix, and real-time synthesis from Gemini.",
      },
      { property: "og:title", content: "Luna · Lord of Wisdom" },
      {
        property: "og:description",
        content: "Live cognition stream, query matrix, and real-time synthesis inside Luna.",
      },
    ],
  }),
  component: InsightPage,
});

function InsightPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [query, setQuery] = useState("");
  const { user } = useAuth();

  const { isListening, isProcessing, quota, toggleListen, handleMasterInput } = useLunaAI(
    (newMsgs) => {
      setMessages((prev) => [...prev, ...newMsgs]);
    },
    (loadedHistory) => {
      if (loadedHistory.length > 0) {
        setMessages(loadedHistory);
      }
    }
  );

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim() || isProcessing) return;
    const textToSend = query;
    setQuery("");
    handleMasterInput(textToSend);
  };

  const handleQuickPrompt = (promptText: string) => {
    setQuery("");
    handleMasterInput(promptText);
  };

  return (
    <Shell onSearch={(q) => handleMasterInput(q)}>
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Cognition stream / Live History */}
          <Reveal>
            <Pane className="h-full flex flex-col justify-between">
              <div>
                <Header title="Live Cognition Log" note={isProcessing ? "Processing..." : "Active"} />
                <div className="mt-5 max-h-[500px] overflow-y-auto space-y-4 pr-2">
                  {messages.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground rune">
                      《 No active thought trace. Initiate query below. 》
                    </div>
                  ) : (
                    messages.map((m, i) => (
                      <motion.div
                        key={m.id || i}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.05 * i, duration: 0.5 }}
                        className="group border-l border-border/60 pl-4 transition-colors duration-500 hover:border-primary"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rune text-[0.6rem] text-muted-foreground">
                            {m.from === "sage" ? "LUNA" : "MASTER"}
                          </span>
                          <span className="rune text-[0.6rem] text-primary">
                            {m.from === "sage" ? "Analysis" : "Query"}
                          </span>
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-secondary/85 transition-colors group-hover:text-foreground">
                          {m.text}
                        </p>
                        {m.analysis && (
                          <div className="mt-2 space-y-1 rounded-lg border border-primary/20 bg-surface-lowest/60 p-2.5">
                            {m.analysis.map((line, idx) => (
                              <p key={idx} className="rune text-[0.6rem] text-primary/90">
                                • {line}
                              </p>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    ))
                  )}
                </div>
              </div>
            </Pane>
          </Reveal>

          {/* Sacred Core Visualizer & Query Form */}
          <Reveal delay={0.1}>
            <div className="flex h-full flex-col items-center justify-between gap-8">
              <Pane className="flex w-full flex-col items-center py-10" interactive={false}>
                <p className="rune text-primary">Luna · Lord of Wisdom</p>
                <h1 className="display mt-2 text-center text-3xl text-foreground md:text-4xl">
                  Divine Logic
                </h1>
                <SacredCore size={300} label={isProcessing ? "ANALYSING..." : isListening ? "LISTENING..." : "CORE ACTIVE"} className="mt-6" />
                <div className="mt-8 grid w-full grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="display text-2xl text-primary">
                      <Counter value={messages.length} decimals={0} />
                    </p>
                    <p className="rune mt-1 text-[0.6rem] text-muted-foreground">Total Messages</p>
                  </div>
                  <div>
                    <p className="display text-2xl text-primary">
                      <Counter value={quota?.count || 100} decimals={0} />
                    </p>
                    <p className="rune mt-1 text-[0.6rem] text-muted-foreground">Voice Quota</p>
                  </div>
                  <div>
                    <p className="display text-2xl text-primary">
                      <Counter value={99.8} decimals={1} />%
                    </p>
                    <p className="rune mt-1 text-[0.6rem] text-muted-foreground">Coherence</p>
                  </div>
                </div>
              </Pane>

              {/* Query Matrix Input */}
              <Pane className="w-full">
                <Header title="Query Matrix" note="Live Execution" />
                <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2 rounded-xl border border-border/60 bg-surface-lowest/60 px-4 py-3 transition-colors duration-500 focus-within:border-primary/60">
                  <Sparkles className="size-4 shrink-0 text-primary" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={isListening ? "Listening to Master's voice..." : "Ask Luna to derive…"}
                    className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
                  />
                  {query.length === 0 && !isListening && <span className="animate-caret text-primary">▌</span>}

                  {/* Mic Voice Button */}
                  <motion.button
                    type="button"
                    onClick={toggleListen}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors ${
                      isListening ? "bg-red-500/20 text-red-400 border border-red-500/50" : "bg-primary/15 text-primary hover:bg-primary/25"
                    }`}
                    aria-label="Voice input"
                  >
                    {isListening ? <MicOff className="size-3.5 animate-pulse" /> : <Mic className="size-3.5" />}
                  </motion.button>

                  {/* Send Button */}
                  <motion.button
                    type="submit"
                    disabled={isProcessing || !query.trim()}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary transition-colors hover:bg-primary/25 disabled:opacity-50"
                    aria-label="Send query"
                  >
                    <Send className="size-3.5" />
                  </motion.button>
                </form>

                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    "Analyse system status",
                    "Calibrate ElevenLabs voice",
                    "Summarise active logs",
                  ].map((s) => (
                    <button
                      key={s}
                      onClick={() => handleQuickPrompt(s)}
                      className="rune rounded-lg border border-border/50 px-2.5 py-1 text-[0.6rem] text-muted-foreground transition-all duration-400 hover:border-primary/50 hover:text-primary"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </Pane>
            </div>
          </Reveal>

          {/* Calculus & System Connection Telemetry */}
          <Reveal delay={0.2}>
            <div className="flex h-full flex-col gap-6">
              <Pane>
                <Header title="Engine Metrics" note="Gemini 3.5 Flash" />
                <div className="mt-5 space-y-6">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="rune text-muted-foreground">Inference Rate</span>
                      <span className="display text-lg text-primary">0.003s</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="rune text-muted-foreground">TTS Bandwidth</span>
                      <span className="display text-lg text-primary">128 kbps</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="rune text-muted-foreground">Firestore Latency</span>
                      <span className="display text-lg text-primary">12ms</span>
                    </div>
                  </div>
                </div>
              </Pane>

              <Pane className="flex-1">
                <Header title="Lattice Telemetry" note="Real-time" />
                <div className="mt-5 space-y-5">
                  <Meter label="Gemini AI Core" value={100} readout="ONLINE" />
                  <Meter label="Firestore Cloud Storage" value={98} readout="CONNECTED" />
                  <Meter label="ElevenLabs Speech Engine" value={95} readout="READY" />
                </div>
                <a
                  href="/system"
                  className="rune mt-6 inline-flex items-center gap-1.5 text-primary transition-colors hover:text-primary-bright"
                >
                  System diagnostics <ArrowUpRight className="size-3.5" />
                </a>
              </Pane>
            </div>
          </Reveal>
        </div>
      </div>
    </Shell>
  );
}

function Header({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="display text-lg text-foreground">{title}</h2>
      <span className="rune text-[0.6rem] text-muted-foreground">{note}</span>
    </div>
  );
}
