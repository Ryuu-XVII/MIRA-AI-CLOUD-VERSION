import { createRoot } from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

const root = document.getElementById("root");
if (root) {
  const app = createRoot(root);
  const overlay = isTauri()
    ? getCurrentWindow().label === "companion"
    : new URLSearchParams(location.search).get("view") === "companion";
  if (overlay) {
    void import("@/companion/Companion").then(({ Companion }) => app.render(<Companion />));
  } else {
    void import("@/companion/Core").then(({ Core }) => app.render(<Core />));
  }
}
