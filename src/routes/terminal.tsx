import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/luna/Shell";
import { Meter, PageHeading, Pane, Reveal, Typewriter } from "@/components/luna/primitives";
import { useLunaAI, Msg } from "@/hooks/useLunaAI";

export const Route = createFileRoute("/terminal")({
  head: () => ({
    meta: [
      { title: "Luna — Command Crucible" },
      { name: "description", content: "The Luna command shell: direct prompt input, neural stream, and telemetry." },
      { property: "og:title", content: "Luna — Command Crucible" },
      { property: "og:description", content: "The Luna command shell: direct prompt input, neural stream, and telemetry." },
    ],
  }),
  component: TerminalPage,
});

function TerminalPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);

  const { isProcessing, handleMasterInput } = useLunaAI((incoming) => {
    setMessages((previous) => [...previous, ...incoming]);
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isProcessing) return;
    const command = input;
    setInput("");
    handleMasterInput(command);
  };

  return (
    <Shell>
      <div className="mx-auto max-w-6xl">
        <PageHeading
          eyebrow="LUNA_CLI_v3.5"
          title="Command Crucible"
          blurb="Speak to the core directly via command prompt. Every prompt is processed live by Gemini 3.5."
        />

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Reveal>
            <Pane className="font-[family-name:var(--font-rune)]" interactive={false}>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-destructive/70" />
                <span className="size-2 rounded-full bg-primary/70" />
                <span className="size-2 rounded-full bg-tertiary/60" />
                <span className="rune ml-2 text-[0.6rem] text-muted-foreground">luna · live terminal prompt</span>
              </div>
              <div className="mt-5 max-h-80 overflow-y-auto space-y-2 text-sm pr-2">
                <p className="text-secondary/80">
                  <span className="text-primary">›</span> 《 System initialized. Individual Luna online. State command, Master. 》
                </p>
                {messages.map((m, i) => (
                  <div key={m.id || i} className="space-y-1">
                    <p className={m.from === "master" ? "text-primary font-semibold" : "text-foreground"}>
                      <span className="text-muted-foreground">{m.from === "master" ? "master@luna ~" : "luna@sage ~"}</span> {m.text}
                    </p>
                    {m.analysis && (
                      <div className="pl-4 text-xs text-primary/80">
                        {m.analysis.map((line, idx) => (
                          <p key={idx}>• {line}</p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2 border-t border-border/50 pt-4 text-sm">
                <span className="text-primary">master@luna ~</span>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="invoke command prompt…"
                  className="w-full bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                />
                <span className="animate-caret text-primary">▌</span>
              </form>
            </Pane>
          </Reveal>

          <div className="space-y-6">
            <Reveal delay={0.12}>
              <Pane>
                <p className="rune text-primary">Live Neural Telemetry</p>
                <div className="mt-4 space-y-3 text-xs text-secondary/90 font-[family-name:var(--font-rune)]">
                  <p>• Model: Gemini 3.5 Flash-Lite</p>
                  <p>• System Role: Raphael / Lord of Wisdom</p>
                  <p>• Auth State: Active Master Token</p>
                  <p>• Voice Engine: ElevenLabs Streaming</p>
                </div>
              </Pane>
            </Reveal>
            <Reveal delay={0.2}>
              <Pane>
                <p className="rune text-primary">Lattice Core Metrics</p>
                <div className="mt-5 space-y-5">
                  <Meter label="Gemini Response Rate" value={100} readout="100%" />
                  <Meter label="Inference Load" value={isProcessing ? 92 : 24} readout={isProcessing ? "92%" : "24%"} />
                  <Meter label="Memory Integrity" value={98} readout="98%" />
                </div>
              </Pane>
            </Reveal>
          </div>
        </div>
      </div>
    </Shell>
  );
}
