import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/luna/Shell";
import { Chip, PageHeading, Pane, Reveal } from "@/components/luna/primitives";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { db } from "@/lib/firebase";
import { collection, getDocs, getDoc, doc } from "firebase/firestore";
import { Msg } from "@/hooks/useLunaAI";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Luna — Cognitive History" },
      { name: "description", content: "The chronicle of Master's interactions with Luna stored in Firestore." },
      { property: "og:title", content: "Luna — Cognitive History" },
      { property: "og:description", content: "The chronicle of Master's interactions with Luna stored in Firestore." },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadHistory() {
      setLoading(true);
      const uidsToTry = Array.from(new Set([user?.uid, "guest_master"])).filter(Boolean) as string[];

      let loadedMsgs: Msg[] = [];

      for (const uid of uidsToTry) {
        try {
          // 1. Try reading /users/{uid}/messages subcollection
          const messagesRef = collection(db, "users", uid, "messages");
          const snap = await getDocs(messagesRef);

          if (!snap.empty) {
            loadedMsgs = snap.docs.map((docSnap, i) => {
              const data = docSnap.data();
              return {
                id: Date.now() + i,
                from: data.from || "master",
                text: data.text || "",
                analysis: data.from === "sage" ? ["Retrieved from Firestore memory subcollection"] : undefined,
              };
            });
            break;
          }

          // 2. Try reading /users/{uid} document chatHistory array
          const userDoc = await getDoc(doc(db, "users", uid));
          if (userDoc.exists() && userDoc.data().chatHistory) {
            const parsed = JSON.parse(userDoc.data().chatHistory);
            if (Array.isArray(parsed) && parsed.length >= 2) {
              loadedMsgs = parsed.slice(2).map((item: any, i: number) => ({
                id: Date.now() + i,
                from: item.role === "user" ? "master" : "sage",
                text: item.parts?.[0]?.text || "",
                analysis: ["Retrieved from Firestore chatHistory array"],
              }));
              break;
            }
          }
        } catch (err) {
          console.warn(`Error reading history for UID ${uid}:`, err);
        }
      }

      setMessages(loadedMsgs);
      setLoading(false);
    }

    loadHistory();
  }, [user]);

  return (
    <Shell>
      <div className="mx-auto max-w-4xl">
        <PageHeading
          eyebrow="Firestore Record Log"
          title="Cognitive History"
          blurb="Every interaction recorded between Master and Luna, preserved across sessions."
        />

        <div className="relative mt-14 pl-8 md:pl-0">
          <span
            aria-hidden
            className="absolute left-2 top-0 h-full w-px md:left-1/2"
            style={{
              background:
                "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--primary) 55%, transparent), transparent)",
            }}
          />
          <div className="space-y-10">
            {loading ? (
              <Pane className="text-center py-10">
                <p className="rune text-primary animate-pulse">《 Querying Firestore Memory Database... 》</p>
              </Pane>
            ) : messages.length === 0 ? (
              <Pane className="text-center py-10">
                <p className="rune text-muted-foreground">《 No historical logs found in Firestore. 》</p>
              </Pane>
            ) : (
              messages.map((m, i) => (
                <Reveal key={m.id || i} delay={i * 0.04}>
                  <div
                    className={`relative md:flex md:items-start ${i % 2 ? "md:flex-row-reverse" : ""}`}
                  >
                    <span className="bloom absolute -left-[26px] top-6 size-2.5 rounded-full bg-primary md:left-1/2 md:-translate-x-1/2" />
                    <div className="md:w-1/2 md:px-8">
                      <Pane>
                        <p className="rune text-primary">{m.from === "sage" ? "LUNA SAGE" : "MASTER"}</p>
                        <p className="mt-3 text-sm leading-relaxed text-secondary/90">{m.text}</p>
                        {m.analysis && (
                          <div className="mt-4 space-y-1 rounded-lg border border-border/50 bg-surface-lowest/60 p-3">
                            {m.analysis.map((line, idx) => (
                              <p key={idx} className="rune text-[0.6rem] text-muted-foreground">
                                {line}
                              </p>
                            ))}
                          </div>
                        )}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Chip active>{m.from}</Chip>
                        </div>
                      </Pane>
                    </div>
                  </div>
                </Reveal>
              ))
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
