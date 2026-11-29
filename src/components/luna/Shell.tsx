import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  Bell,
  BrainCircuit,
  Clock3,
  Eye,
  KeyRound,
  Network,
  Search,
  SlidersHorizontal,
  TerminalSquare,
  Menu,
  LogOut,
  Sparkles,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Ambient } from "./Ambient";
import { LunaSigil } from "./SacredCore";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";

const NAV = [
  { to: "/", label: "Insight", icon: Eye },
  { to: "/cognition", label: "Cognition", icon: BrainCircuit },
  { to: "/archives", label: "Archives", icon: Archive },
  { to: "/system", label: "System", icon: SlidersHorizontal },
  { to: "/terminal", label: "Terminal", icon: TerminalSquare },
  { to: "/mapping", label: "Mapping", icon: Network },
  { to: "/history", label: "History", icon: Clock3 },
  { to: "/sanctum", label: "Sanctum", icon: KeyRound },
] as const;

export function Shell({ children, onSearch }: { children: ReactNode; onSearch?: (query: string) => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [searchVal, setSearchVal] = useState("");
  const { user } = useAuth();

  const handleSearchSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchVal.trim() && onSearch) {
      onSearch(searchVal.trim());
      setSearchVal("");
    }
  };

  return (
    <div className="relative min-h-screen">
      <Ambient />

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border/50 bg-surface-lowest/80 backdrop-blur-2xl transition-transform duration-500 ease-out lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-3 px-6 py-7">
          <span className="relative grid size-10 place-items-center">
            <LunaSigil className="animate-spin-slow absolute inset-0 text-primary/70" />
            <span className="display text-bloom text-lg text-primary">M</span>
          </span>
          <div>
            <p className="display text-lg leading-none text-foreground">Luna</p>
            <p className="rune mt-1 text-[0.6rem] text-muted-foreground">Lord of Wisdom</p>
          </div>
        </div>

        <div className="gold-rule mx-6" />

        <nav className="mt-6 flex-1 space-y-1 px-3">
          {NAV.map((item, i) => {
            const active = pathname === item.to;
            return (
              <motion.div
                key={item.to}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 * i, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <Link
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-300",
                    active
                      ? "text-primary"
                      : "text-secondary/70 hover:text-foreground",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-glow"
                      className="absolute inset-0 rounded-lg border border-primary/40 bg-primary/8"
                      transition={{ type: "spring", stiffness: 320, damping: 30 }}
                      style={{ boxShadow: "var(--glow-gold)" }}
                    />
                  )}
                  <item.icon className="relative size-4 transition-transform duration-500 group-hover:scale-110" />
                  <span className="rune relative">{item.label}</span>
                </Link>
              </motion.div>
            );
          })}
        </nav>

        {/* Real Authenticated User Profile */}
        <div className="m-4 rounded-xl border border-border/60 bg-surface-container/70 p-4">
          <div className="flex items-center justify-between">
            <p className="rune text-[0.6rem] text-muted-foreground">Master Identity</p>
            <button
              onClick={() => signOut(auth)}
              title="Sign Out"
              className="text-muted-foreground hover:text-destructive transition-colors"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
          <p className="mt-1 text-xs font-semibold text-foreground truncate">
            {user?.displayName || user?.email || "Master Adnaan"}
          </p>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-high">
            <div className="h-full w-full rounded-full bg-primary/80" />
          </div>
        </div>
      </aside>

      {open && (
        <button
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-surface-lowest/70 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Main column */}
      <div className="relative z-10 lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-border/40 bg-surface/70 px-4 py-3 backdrop-blur-2xl md:px-8">
          <button
            onClick={() => setOpen((v) => !v)}
            className="grid size-9 place-items-center rounded-lg border border-border/60 text-secondary lg:hidden"
            aria-label="Toggle navigation"
          >
            <Menu className="size-4" />
          </button>

          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              onKeyDown={handleSearchSubmit}
              placeholder="Invoke a query (Press Enter)…"
              className="rune w-full rounded-xl border border-border/60 bg-surface-container/60 py-2 pl-9 pr-3 text-foreground placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-0 transition-colors duration-300"
            />
          </div>

          <div className="hidden items-center gap-6 md:flex">
            <StatusPip label="Manas" value="Active" />
            <StatusPip label="System" value="Coherent" />
          </div>

          <div className="relative grid size-9 place-items-center rounded-lg border border-border/60 text-primary">
            <Sparkles className="size-4 animate-pulse" />
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.main
            key={pathname}
            initial={{ opacity: 0, y: 16, scale: 0.99, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, scale: 0.995, filter: "blur(8px)" }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="relative px-4 py-10 md:px-8 lg:py-14"
          >
            <span
              aria-hidden
              className="animate-scan pointer-events-none absolute inset-x-0 top-0 h-16"
              style={{
                background:
                  "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--primary) 8%, transparent), transparent)",
              }}
            />
            {children}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  );
}

function StatusPip({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="bloom size-1.5 animate-pulse rounded-full bg-primary" />
      <span className="rune text-[0.6rem] text-muted-foreground">{label}</span>
      <span className="rune text-primary">{value}</span>
    </div>
  );
}
