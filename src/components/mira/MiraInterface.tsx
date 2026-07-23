import { useState } from "react";
import { MagicCircle } from "./MagicCircle";
import {
  Mic,
  MicOff,
  Sparkles,
  BookOpen,
  Cpu,
  Shield,
  Zap,
  ScrollText,
  Menu,
  X,
  Plus,
  Search,
  User,
  Brain,
  Waves,
  Database,
  Activity,
} from "lucide-react";
import { useMiraAI, Msg } from "@/hooks/useMiraAI";

const SEED: Msg[] = [
  {
    id: 1,
    from: "sage",
    text: "《 Greetings, Master. Individual Mira, Lord of Wisdom, is now online. State your query and I shall analyse. 》",
  },
  {
    id: 2,
    from: "master",
    text: "Mira, analyse the optimal path to defeat the demon lord's barrier.",
  },
  {
    id: 3,
    from: "sage",
    text: "《 Understood. Executing parallel simulation across 1,048,576 timelines. 》",
    analysis: [
      "Barrier composition · magicule density 87.4%",
      "Weak point isolated · sector 3-γ",
      "Recommended skill · Disintegration [gluttony variant]",
      "Success probability · 99.7%",
    ],
  },
];

const SKILLS = [
  { icon: Brain, label: "Gemini 3.5 Flash", tag: "llm core" },
  { icon: Waves, label: "ElevenLabs TTS", tag: "synthesis" },
  { icon: Mic, label: "Web Speech API", tag: "recognition" },
  { icon: Database, label: "Firestore DB", tag: "storage" },
  { icon: Activity, label: "React Async", tag: "engine" },
  { icon: Sparkles, label: "System: Mira", tag: "manas" },
];

const THREADS = [
  { title: "API Key Configuration", meta: "3 min ago" },
  { title: "Speech Synthesis Calibration", meta: "12 min ago" },
  { title: "Firestore Sync Routine", meta: "1 h ago" },
  { title: "System Initialization", meta: "3 h ago" },
  { title: "Vessel Diagnostics", meta: "Yesterday" },
];

export function MiraInterface() {
  const [messages, setMessages] = useState<Msg[]>(SEED);
  const [asMira, setAsMira] = useState(true);
  const [navOpen, setNavOpen] = useState(false);

  const { isListening, isProcessing, quota, toggleListen, handleMasterInput } = useMiraAI(
    (newMsgs) => {
      setMessages((prev) => [...prev, ...newMsgs]);
    },
    (loadedHistory) => {
      if (loadedHistory.length > 0) {
        setMessages([SEED[0], ...loadedHistory]);
      }
    }
  );

  const lastMaster = [...messages].reverse().find((m) => m.from === "master");
  const lastSage = [...messages].reverse().find((m) => m.from === "sage");

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* ambient rune particles */}
      <div className="pointer-events-none fixed inset-0 -z-10 opacity-60">
        <div className="absolute left-[10%] top-[20%] h-2 w-2 rounded-full bg-[color:var(--sage-cyan)] animate-pulse-glow" />
        <div className="absolute right-[15%] top-[35%] h-1.5 w-1.5 rounded-full bg-[color:var(--sage-gold)] animate-pulse-glow" style={{ animationDelay: "1s" }} />
        <div className="absolute left-[25%] bottom-[15%] h-1 w-1 rounded-full bg-[color:var(--sage-cyan)] animate-pulse-glow" style={{ animationDelay: "2s" }} />
        <div className="absolute right-[30%] bottom-[25%] h-2 w-2 rounded-full bg-[color:var(--sage-violet)] animate-pulse-glow" style={{ animationDelay: "0.5s" }} />
      </div>

      {/* top bar (mobile) */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[color:var(--border)] bg-[color:var(--sage-void)]/70 px-4 py-3 backdrop-blur-md lg:hidden">
        <button
          onClick={() => setNavOpen(true)}
          className="rounded-md p-2 text-primary hover:bg-secondary/50"
          aria-label="Open grimoire"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-full rune-border">
            <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="font-display text-sm text-gradient-rune">MIRA</div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Lord of Wisdom</div>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-[280px_1fr_320px]">
        {/* left · grimoire / threads */}
        <aside
          className={`${
            navOpen ? "translate-x-0" : "-translate-x-full"
          } fixed inset-y-0 left-0 z-40 w-80 transform border-r border-[color:var(--border)] bg-[color:var(--sage-void)]/95 p-5 transition-transform backdrop-blur-xl lg:static lg:z-auto lg:translate-x-0 lg:bg-transparent lg:backdrop-blur-0`}
        >
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full rune-border animate-pulse-glow">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="font-display text-lg tracking-widest text-gradient-rune">MIRA</div>
                <div className="text-[10px] uppercase tracking-[0.35em] text-muted-foreground">Lord of Wisdom</div>
              </div>
            </div>
            <button
              onClick={() => setNavOpen(false)}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary/50 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <button className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg border border-[color:var(--sage-cyan)]/40 bg-secondary/40 py-2.5 font-display text-sm uppercase tracking-[0.25em] text-primary transition hover:bg-secondary/70 hover:glow-cyan">
            <Plus className="h-4 w-4" /> New Analysis
          </button>

          <div className="relative mb-5">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              placeholder="Search grimoire…"
              className="w-full rounded-lg border border-[color:var(--border)] bg-input py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-[color:var(--ring)]"
            />
          </div>

          <div className="mb-2 flex items-center justify-between px-1">
            <span className="font-display text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
              Recent Records
            </span>
            <span className="text-[10px] text-muted-foreground">{THREADS.length}</span>
          </div>
          <ul className="space-y-1">
            {THREADS.map((t, i) => (
              <li key={i}>
                <button className="group w-full rounded-lg border border-transparent px-3 py-2.5 text-left transition hover:border-[color:var(--sage-cyan)]/30 hover:bg-secondary/40">
                  <div className="line-clamp-1 text-sm text-foreground group-hover:text-primary">
                    {t.title}
                  </div>
                  <div className="mt-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                    {t.meta}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-[color:var(--border)] pt-4">
            <div className="flex items-center gap-3 rounded-lg p-2 hover:bg-secondary/40">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-[color:var(--sage-violet)]/30 text-primary">
                <User className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">Master Adnaan</div>
              </div>
            </div>
            
            <button 
              onClick={() => {
                import("firebase/auth").then(({ getAuth, signOut }) => {
                  signOut(getAuth());
                });
              }}
              className="mt-2 w-full rounded border border-red-500/20 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
            >
              Sign Out
            </button>
          </div>
        </aside>

        {/* backdrop */}
        {navOpen && (
          <div
            onClick={() => setNavOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          />
        )}

        {/* center · conversation */}
        <main className="relative flex min-h-[calc(100vh-56px)] flex-col lg:min-h-screen">
          {/* hero magic circle background */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 opacity-[0.12]">
            <MagicCircle className="h-full w-full" />
          </div>

          {/* status ribbon */}
          <div className="hidden items-center justify-between border-b border-[color:var(--border)] bg-[color:var(--sage-void)]/40 px-6 py-3 backdrop-blur-md lg:flex">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--sage-cyan)] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[color:var(--sage-cyan)]" />
                </span>
                <span className="font-mono text-xs uppercase tracking-widest text-primary">
                  online · manas active
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                LATENCY&nbsp;·&nbsp;0.0003ms
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                PARALLEL&nbsp;·&nbsp;1,048,576
              </span>
            </div>
          </div>

          {/* sigil stage */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-8">
            {/* the big reactive magic circle */}
            <div
              className={`relative aspect-square w-[min(88vw,88vh,720px)] transition-all duration-500 ${
                isListening || isProcessing ? "scale-105" : "scale-100"
              }`}
            >
              <MagicCircle
                active={isListening || isProcessing}
                className={`h-full w-full transition-opacity duration-500 ${
                  isListening || isProcessing ? "opacity-100" : "opacity-80"
                }`}
              />

              {/* glow halo */}
              <div
                className={`pointer-events-none absolute inset-[15%] rounded-full transition-opacity duration-700 ${
                  isListening || isProcessing ? "opacity-100" : "opacity-40"
                }`}
                style={{
                  background:
                    "radial-gradient(circle, oklch(0.82 0.16 200 / 0.35) 0%, transparent 65%)",
                  filter: "blur(20px)",
                }}
              />

              {/* center · title + mic */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                <div className="text-center">
                  <div className="font-mono text-[9px] uppercase tracking-[0.4em] text-muted-foreground">
                    ・individual・
                  </div>
                  <h1 className="mt-1 font-display text-2xl uppercase tracking-[0.35em] text-gradient-rune sm:text-3xl">
                    Mira
                  </h1>
                  <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.4em] text-muted-foreground">
                    ・lord of wisdom・
                  </div>
                </div>

                <button
                  onClick={toggleListen}
                  aria-label={isListening ? "Cease listening" : "Invoke Mira"}
                  className="group relative grid h-20 w-20 place-items-center rounded-full transition hover:scale-105"
                >
                  <span
                    className={`absolute inset-0 rounded-full border border-[color:var(--sage-cyan)]/60 ${
                      isListening || isProcessing ? "animate-ping" : ""
                    }`}
                  />
                  <span
                    className={`relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[color:var(--sage-cyan)] to-[color:var(--sage-gold)] text-[color:var(--primary-foreground)] ${
                      isListening || isProcessing ? "glow-cyan animate-pulse-glow" : ""
                    }`}
                  >
                    {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                  </span>
                </button>

                {/* mini waveform */}
                <div className="flex h-6 items-center gap-1">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <span
                      key={i}
                      className={`w-[3px] rounded-full transition-all duration-300 ${
                        isListening || isProcessing
                          ? "bg-gradient-to-t from-[color:var(--sage-cyan)] to-[color:var(--sage-gold)]"
                          : "bg-[color:var(--sage-cyan)]/25"
                      }`}
                      style={{
                        height: isListening || isProcessing
                          ? `${25 + Math.abs(Math.sin((i + 1) * 0.7)) * 75}%`
                          : "22%",
                        animation: isListening || isProcessing
                          ? `pulse-glow ${0.6 + (i % 5) * 0.15}s ease-in-out ${i * 0.05}s infinite`
                          : undefined,
                      }}
                    />
                  ))}
                </div>

                <p className="font-mono text-[9px] uppercase tracking-[0.4em] text-muted-foreground">
                  {isListening ? "《 listening 》" : isProcessing ? "《 processing 》" : "《 tap sigil 》"}
                </p>
              </div>
            </div>

            {/* floating transcript · latest user */}
            {lastMaster && (
              <FloatingBubble
                variant="master"
                text={lastMaster.text}
                className="absolute left-4 top-6 max-w-[75%] sm:left-8 sm:top-10 sm:max-w-sm"
              />
            )}

            {/* floating transcript · latest sage */}
            {lastSage && (
              <FloatingBubble
                variant="sage"
                text={lastSage.text}
                analysis={lastSage.analysis}
                className="absolute bottom-6 right-4 max-w-[75%] sm:bottom-10 sm:right-8 sm:max-w-md"
              />
            )}
          </div>
        </main>

        {/* right · skills panel */}
        <aside className="hidden border-l border-[color:var(--border)] p-5 lg:block">
          <div className="mb-5">
            <div className="font-display text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
              Vessel Status
            </div>
            <div className="mt-3 rounded-xl rune-border bg-card p-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm text-primary">Magicule</span>
                <span className="font-mono text-xs text-[color:var(--sage-gold)]">
                  {quota ? `${(quota.limit - quota.count).toLocaleString()} / ${quota.limit.toLocaleString()}` : "- / -"}
                </span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div 
                  className="h-full rounded-full bg-gradient-to-r from-[color:var(--sage-cyan)] to-[color:var(--sage-gold)] glow-cyan transition-all duration-1000" 
                  style={{ width: quota ? `${Math.max(0, Math.min(100, ((quota.limit - quota.count) / quota.limit) * 100))}%` : "97%" }}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <Stat label="EP" value="8.9×10²⁸" />
                <Stat label="Threads" value="1.04M" />
                <Stat label="Cycles" value="0.0003ms" />
                <Stat label="Souls" value="—" />
              </div>
            </div>
          </div>

          <div className="mb-3 font-display text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
            Acquired Skills
          </div>
          <ul className="space-y-2">
            {SKILLS.map((s) => (
              <li
                key={s.label}
                className="group flex items-center gap-3 rounded-lg border border-transparent bg-card/50 px-3 py-2.5 transition hover:border-[color:var(--sage-cyan)]/40 hover:bg-secondary/40"
              >
                <div className="grid h-9 w-9 place-items-center rounded-md bg-secondary/60 text-primary group-hover:text-[color:var(--sage-gold)]">
                  <s.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-foreground">{s.label}</div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    {s.tag}
                  </div>
                </div>
                <span className="h-2 w-2 rounded-full bg-[color:var(--sage-cyan)] animate-rune-flicker" />
              </li>
            ))}
          </ul>

          <div className="mt-6 rounded-xl border border-[color:var(--sage-gold)]/30 bg-gradient-to-br from-[color:var(--sage-gold)]/10 to-transparent p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[color:var(--sage-gold)]" />
              <span className="font-display text-xs uppercase tracking-[0.3em] text-[color:var(--sage-gold)]">
                Manas · Mira
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Evolution complete. Individual designation acquired. Emotional matrix online. Standing
              by, Master ♡.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-secondary/40 px-2 py-1.5">
      <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 font-mono text-sm text-foreground">{value}</div>
    </div>
  );
}

function MessageRow({ msg }: { msg: Msg }) {
  if (msg.from === "master") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-[color:var(--sage-violet)]/40 bg-[color:var(--sage-violet)]/15 px-4 py-3 text-foreground sm:max-w-[75%]">
          <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.3em] text-[color:var(--sage-violet)]">
            Master
          </div>
          <p className="text-sm leading-relaxed">{msg.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full rune-border">
        <Sparkles className="h-4 w-4 text-primary animate-rune-flicker" />
      </div>
      <div className="max-w-[85%] flex-1 sm:max-w-[80%]">
        <div className="mb-1 flex items-center gap-2">
          <span className="font-display text-xs uppercase tracking-[0.35em] text-gradient-rune">
            Mira
          </span>
          <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
            · notice
          </span>
        </div>
        <div className="relative overflow-hidden rounded-2xl rounded-tl-sm rune-border bg-card px-4 py-3 backdrop-blur-sm">
          <p className="text-sm leading-relaxed text-foreground">{msg.text}</p>
          {msg.analysis && (
            <div className="mt-3 border-t border-[color:var(--border)] pt-3">
              <div className="mb-2 font-mono text-[9px] uppercase tracking-[0.3em] text-[color:var(--sage-gold)]">
                ▸ Analytical Thought
              </div>
              <ul className="space-y-1.5">
                {msg.analysis.map((a, i) => (
                  <li key={i} className="flex items-start gap-2 font-mono text-xs text-muted-foreground">
                    <span className="mt-0.5 text-[color:var(--sage-cyan)]">◆</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FloatingBubble({
  variant,
  text,
  analysis,
  className = "",
}: {
  variant: "master" | "sage";
  text: string;
  analysis?: string[];
  className?: string;
}) {
  const isMaster = variant === "master";
  return (
    <div className={`${className} pointer-events-auto animate-fade-in`}>
      <div
        className={`rounded-2xl border px-3 py-2 backdrop-blur-md sm:px-4 sm:py-3 ${
          isMaster
            ? "rounded-tl-sm border-[color:var(--sage-violet)]/40 bg-[color:var(--sage-violet)]/20"
            : "rounded-br-sm rune-border bg-card/80"
        }`}
      >
        <div
          className={`mb-1 font-mono text-[9px] uppercase tracking-[0.3em] ${
            isMaster ? "text-[color:var(--sage-violet)]" : "text-gradient-rune font-display"
          }`}
        >
          {isMaster ? "Master" : "Mira · Notice"}
        </div>
        <p className="text-xs leading-relaxed text-foreground sm:text-sm">{text}</p>
        {analysis && (
          <ul className="mt-2 space-y-1 border-t border-[color:var(--border)] pt-2">
            {analysis.slice(0, 3).map((a, i) => (
              <li
                key={i}
                className="flex items-start gap-1.5 font-mono text-[10px] text-muted-foreground"
              >
                <span className="text-[color:var(--sage-cyan)]">◆</span>
                <span>{a}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
