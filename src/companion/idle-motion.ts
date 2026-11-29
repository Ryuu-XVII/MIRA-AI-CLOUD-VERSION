import { useEffect } from "react";
import type { MotionAction } from "./performance";

const idleRoutine = [
  { after: 6500, action: "look" },
  { after: 5500, action: "sigh" },
  { after: 4400, action: "stretch" },
  { after: 3900, action: "walk" },
  { after: 8200, action: "sit" },
  { after: 10000, action: "cross" },
  { after: 14000, action: "doze" },
  { after: 20000, action: "stand" },
] as const satisfies ReadonlyArray<{ after: number; action: MotionAction }>;

export function useIdleMotion(enabled: boolean, move: (action: MotionAction) => void) {
  useEffect(() => {
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let index = 0;
    let timer: number;
    function schedule() {
      const step = idleRoutine[index];
      timer = window.setTimeout(() => {
        move(step.action);
        index = (index + 1) % idleRoutine.length;
        schedule();
      }, step.after);
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [enabled, move]);
}
