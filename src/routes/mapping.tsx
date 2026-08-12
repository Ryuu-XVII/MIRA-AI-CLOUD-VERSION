import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useState } from "react";
import { Shell } from "@/components/mira/Shell";
import { Meter, PageHeading, Pane, Reveal } from "@/components/mira/primitives";
import { useMiraAI, Msg } from "@/hooks/useMiraAI";

export const Route = createFileRoute("/mapping")({
  head: () => ({
    meta: [
      { title: "Mira — Ontological Topology" },
      { name: "description", content: "Explore Mira's neural mapping and node resonance." },
      { property: "og:title", content: "Mira — Ontological Topology" },
      { property: "og:description", content: "Explore Mira's neural mapping and node resonance." },
    ],
  }),
  component: MappingPage,
});

const systemNodes = [
  { id: "core", label: "Mira Sacred Core", x: 50, y: 50, size: 8, kind: "Core" },
  { id: "gemini", label: "Gemini 3.5 LLM", x: 28, y: 30, size: 6, kind: "Engine" },
  { id: "firebase", label: "Firestore DB", x: 72, y: 32, size: 6, kind: "Storage" },
  { id: "elevenlabs", label: "ElevenLabs Voice", x: 70, y: 68, size: 5, kind: "Audio" },
  { id: "speech", label: "Web Speech API", x: 26, y: 70, size: 5, kind: "Input" },
];

const systemEdges: [string, string][] = [
  ["core", "gemini"],
  ["core", "firebase"],
  ["core", "elevenlabs"],
  ["core", "speech"],
  ["gemini", "firebase"],
  ["elevenlabs", "speech"],
];

function MappingPage() {
  const [selected, setSelected] = useState<string>("core");
  const [messages, setMessages] = useState<Msg[]>([]);

  // Removed useMiraAI duplicate instance

  const activeNode = systemNodes.find((n) => n.id === selected) || systemNodes[0];

  return (
    <Shell>
      <div className="mx-auto max-w-7xl">
        <PageHeading
          eyebrow="System Topology"
          title="Ontological Mapping"
          blurb="Visual topology of Mira's core architectural modules and their live network links."
        />

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,2fr)_minmax(0,1fr)]">
          {/* Node Selector Panel */}
          <Reveal>
            <Pane className="h-full">
              <p className="rune text-primary">System Nodes</p>
              <div className="mt-6 space-y-3">
                {systemNodes.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => setSelected(n.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      selected === n.id ? "border-primary bg-primary/10 bloom text-primary" : "border-border/50 text-secondary hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{n.label}</span>
                      <span className="rune text-[0.6rem]">{n.kind}</span>
                    </div>
                  </button>
                ))}
              </div>
            </Pane>
          </Reveal>

          {/* Interactive Topology Graph */}
          <Reveal delay={0.1}>
            <Pane className="h-full flex flex-col justify-center items-center" interactive={false}>
              <svg viewBox="0 0 100 100" className="aspect-square w-full max-w-[450px]">
                {systemEdges.map(([a, b]) => {
                  const na = systemNodes.find((n) => n.id === a)!;
                  const nb = systemNodes.find((n) => n.id === b)!;
                  const active = selected === a || selected === b;
                  return (
                    <g key={`${a}-${b}`}>
                      <line
                        x1={na.x}
                        y1={na.y}
                        x2={nb.x}
                        y2={nb.y}
                        stroke="var(--primary)"
                        strokeOpacity={active ? 0.8 : 0.25}
                        strokeWidth={active ? 0.6 : 0.3}
                      />
                    </g>
                  );
                })}
                {systemNodes.map((n) => {
                  const active = selected === n.id;
                  return (
                    <g key={n.id} onClick={() => setSelected(n.id)} className="cursor-pointer">
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={n.size}
                        fill={active ? "var(--primary)" : "var(--surface-high)"}
                        stroke="var(--primary)"
                        strokeWidth={active ? 1.2 : 0.4}
                        fillOpacity={active ? 0.9 : 0.6}
                      />
                      <text
                        x={n.x}
                        y={n.y + n.size + 4}
                        textAnchor="middle"
                        fill="var(--foreground)"
                        fontSize="3.2"
                        className="rune"
                      >
                        {n.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </Pane>
          </Reveal>

          {/* Selected Node Details */}
          <Reveal delay={0.2}>
            <Pane className="h-full">
              <p className="rune text-primary">Node Analysis</p>
              <h3 className="display mt-3 text-xl text-foreground">{activeNode.label}</h3>
              <p className="rune mt-1 text-[0.6rem] text-muted-foreground">Category: {activeNode.kind}</p>
              <div className="mt-6 space-y-5">
                <Meter label="Lattice Coherence" value={98} readout="98%" />
                <Meter label="Live Synchronisation" value={100} readout="ACTIVE" />
                <Meter label="Logged Interactions" value={Math.min(messages.length * 10, 100)} readout={`${messages.length} msgs`} />
              </div>
            </Pane>
          </Reveal>
        </div>
      </div>
    </Shell>
  );
}
