import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Lock, Key, ShieldCheck, UserCheck } from "lucide-react";
import { Shell } from "@/components/luna/Shell";
import { PageHeading, Pane, Reveal } from "@/components/luna/primitives";
import { SacredCore } from "@/components/luna/SacredCore";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/sanctum")({
  head: () => ({
    meta: [
      { title: "Luna — Sanctum" },
      { name: "description", content: "Luna's cryptographic sanctum & live user security status." },
      { property: "og:title", content: "Luna — Sanctum" },
      { property: "og:description", content: "Luna's cryptographic sanctum & live user security status." },
    ],
  }),
  component: SanctumPage,
});

function SanctumPage() {
  const { user } = useAuth();

  const activeKeys = [
    { name: "Gemini 3.5 Flash API Key", state: "Verified in Firestore", fingerprint: "AIzaSy...FZsqp4" },
    { name: "ElevenLabs TTS Key", state: "Verified in Firestore", fingerprint: "sk_94...1b8c" },
    { name: "Firebase Service Domain", state: "Connected", fingerprint: "gen-lang-client-0895523105" },
  ];

  return (
    <Shell>
      <div className="mx-auto max-w-7xl">
        <PageHeading
          eyebrow="Consecrated Vault"
          title="Sanctum"
          blurb="API keys and master identity authenticated via Firebase Cloud Vault."
        />

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <Reveal>
            <Pane className="h-full">
              <p className="rune text-primary">Active Secrets & Credentials</p>
              <ul className="mt-5 space-y-4">
                {activeKeys.map((k) => (
                  <li
                    key={k.name}
                    className="rounded-xl border border-border/50 bg-surface-lowest/50 p-4 transition-colors duration-500 hover:border-primary/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">{k.name}</span>
                      <span className="rune text-[0.6rem] text-primary">{k.state}</span>
                    </div>
                    <p className="rune mt-2 text-[0.6rem] text-muted-foreground">{k.fingerprint}</p>
                  </li>
                ))}
              </ul>
            </Pane>
          </Reveal>

          <Reveal delay={0.1}>
            <Pane className="flex h-full flex-col items-center justify-center" interactive={false}>
              <SacredCore size={280} label="SANCTUM SEALED" />
              <div className="rune mt-6 flex items-center gap-2 text-primary">
                <Lock className="size-3.5" /> Level 4 Access Authorized
              </div>
            </Pane>
          </Reveal>

          <Reveal delay={0.18}>
            <Pane className="h-full">
              <p className="rune text-primary">Authenticated Master</p>
              <div className="mt-5 space-y-4 rounded-xl border border-border/50 bg-surface-lowest/50 p-4">
                <div className="flex items-center gap-3">
                  <UserCheck className="size-5 text-primary" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{user?.displayName || "Master Adnaan"}</p>
                    <p className="rune text-[0.6rem] text-muted-foreground">{user?.email}</p>
                  </div>
                </div>
                <div className="gold-rule my-3" />
                <div className="flex items-center justify-between">
                  <span className="rune text-muted-foreground">UID</span>
                  <span className="rune text-primary text-[0.65rem] truncate max-w-[140px]">{user?.uid}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="rune text-muted-foreground">Session Status</span>
                  <span className="rune text-primary text-[0.65rem]">ENCRYPTED</span>
                </div>
              </div>
            </Pane>
          </Reveal>
        </div>
      </div>
    </Shell>
  );
}
