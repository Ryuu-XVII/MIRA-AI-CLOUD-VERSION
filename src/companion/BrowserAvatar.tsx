import { useCallback, useEffect, useRef, useState } from "react";
import type { mountAvatar } from "./avatar";
import { getDefaultModel, getSelectedModel, saveSelectedModel } from "./model-storage";
import { Upload } from "lucide-react";
import type { Visemes } from "./voice";
import type { Activity } from "./conversation";
import type { MotionAction } from "./performance";
import { useIdleMotion } from "./idle-motion";

export function BrowserAvatar({
  activity,
  readMouth,
  onScene,
  sandbox = false,
}: {
  activity: Activity;
  readMouth: () => Visemes | undefined;
  onScene: (scene: ReturnType<typeof mountAvatar> | null) => void;
  sandbox?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountAvatar> | null>(null);
  const [model, setModel] = useState("");
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(true);
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const { mountAvatar } = await import("./avatar");
        if (!mounted || !canvas.current) return;
        const renderer = mountAvatar(canvas.current, false, true);
        scene.current = renderer;
        renderer.setVoiceMeter(readMouth);
        onScene(renderer);
        const file = (await getSelectedModel()) ?? (sandbox ? await getDefaultModel() : undefined);
        if (mounted && file && (await renderer.loadModel(file)) && mounted) setModel(file.name);
      } catch {
        if (mounted) {
          setSupported(Boolean(scene.current));
          setIssue(scene.current ? "Couldn’t reopen your VRM." : "3D rendering is unavailable.");
        }
      } finally {
        if (mounted) setBusy(false);
      }
    })();
    return () => {
      mounted = false;
      scene.current?.dispose();
      scene.current = null;
      onScene(null);
    };
  }, [onScene, readMouth, sandbox]);
  useEffect(() => {
    scene.current?.setAttention(activity);
  }, [activity, model]);

  const idleMove = useCallback((action: MotionAction) => scene.current?.play(action), []);
  useIdleMotion(sandbox && Boolean(model) && activity === "ready", idleMove);

  return (
    <div className="browser-avatar">
      <canvas ref={canvas} aria-label={model ? `Animated 3D model ${model}` : "3D preview"} />
      <div className="browser-avatar-tools">
        {!model && !issue && (
          <span>
            {busy
              ? "Loading model…"
              : sandbox
                ? "Luna’s VRM is unavailable."
                : "Choose your local Luna VRM."}
          </span>
        )}
        {issue && <span role="alert">{issue}</span>}
        {supported && !sandbox && (
          <label className="core-upload">
            <Upload size={15} /> {model ? "Change VRM" : "Load VRM"}
            <input
              type="file"
              accept=".vrm"
              aria-label="Load VRM"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file || !scene.current) return;
                const renderer = scene.current;
                setBusy(true);
                setIssue("");
                void renderer
                  .loadModel(file)
                  .then(async (loaded) => {
                    if (loaded && scene.current === renderer) {
                      setModel(file.name);
                      await saveSelectedModel(file);
                    }
                  })
                  .catch(() => {
                    if (scene.current === renderer) setIssue("Couldn’t load or save that VRM.");
                  })
                  .finally(() => {
                    if (scene.current === renderer) setBusy(false);
                  });
              }}
            />
          </label>
        )}
      </div>
    </div>
  );
}
