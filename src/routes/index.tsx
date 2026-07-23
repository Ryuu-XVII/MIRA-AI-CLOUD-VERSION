import { createFileRoute } from "@tanstack/react-router";
import { MiraInterface } from "@/components/mira/MiraInterface";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { useAuth } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mira · Lord of Wisdom" },
      { name: "description", content: "Great Sage interface — an arcane AI assistant channeling the analytical wisdom of Mira and Mira." },
      { property: "og:title", content: "Mira · Lord of Wisdom" },
      { property: "og:description", content: "Arcane AI assistant UI inspired by the Great Sage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-black">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <MiraInterface />;
}
