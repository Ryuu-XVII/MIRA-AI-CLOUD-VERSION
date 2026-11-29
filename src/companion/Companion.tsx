import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowUpRight,
  AudioLines,
  Download,
  Mic,
  MicOff,
  Move,
  Send,
  Square,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { mountAvatar } from "./avatar";
import { getDefaultModel, getSelectedModel, saveSelectedModel } from "./model-storage";
import { type Travel } from "./motion";
import {
  motionForCue,
  type Action,
  type CoreStage,
  type MotionAction,
  type PerformanceCue,
} from "./performance";
import { useIdleMotion } from "./idle-motion";
import { apiUrl, type Visemes } from "./voice";
import { useConversation, type Activity } from "./conversation";
import "./styles.css";

const labels: Record<Activity, string> = {
  ready: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};
const motions: Array<{ value: Action; label: string }> = [
  { value: "stand", label: "Stand" },
  { value: "walk", label: "Walk" },
  { value: "jump", label: "Jump" },
  { value: "sit", label: "Sit" },
  { value: "cross", label: "Cross legs" },
  { value: "perch", label: "Perch on app" },
  { value: "wave", label: "Wave" },
  { value: "stretch", label: "Stretch" },
];
const native = isTauri();
document.documentElement.classList.toggle("desktop", native);

export function Companion() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const avatar = useRef<ReturnType<typeof mountAvatar> | null>(null);
  const remoteMouth = useRef<Visemes | undefined>(undefined);
  const [remoteState, setRemoteState] = useState<Activity>("ready");
  const [remoteCaption, setRemoteCaption] = useState("");
  const motionVersion = useRef(0);
  const perched = useRef(false);
  const showing = useRef(true);
  const [visible, setVisible] = useState(true);
  const [interactive, setInteractive] = useState(!native);
  const [action, setAction] = useState<Action>("stand");
  const [motionFps, setMotionFps] = useState<number>();
  const [automatic, setAutomatic] = useState(true);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [graphicsError, setGraphicsError] = useState(false);
  const [model, setModel] = useState("");
  const [customModel, setCustomModel] = useState(false);
  const [modelLoading, setModelLoading] = useState(true);
  const [closeUp, setCloseUp] = useState(false);
  const [savingPreview, setSavingPreview] = useState(false);

  const move = useCallback(async (next: MotionAction, preference = 0, extent = 1) => {
    const scene = avatar.current;
    if (!scene || next === "none" || !showing.current) return;
    const dismount = native && perched.current && (next === "stand" || next === "jump");
    const sitting = next === "sit" || next === "cross" || next === "doze";
    const findSeat = native && !perched.current && sitting;
    const travel = next === "walk" || next === "jump" || next === "perch" || dismount || findSeat;
    const changesStance = travel || next === "stand" || sitting;
    if (!changesStance) {
      scene.play(next);
      return;
    }
    const version = ++motionVersion.current;
    setAction(next);
    if (!native) {
      scene.play(next, undefined, preference, extent);
      return;
    }
    try {
      if (travel) {
        const path = await invoke<Travel | null>("plan_companion_motion", {
          action: dismount ? "dismount" : findSeat ? "perch" : next,
          preference,
          extent,
          seatFraction: findSeat || next === "perch" ? scene.desktopSeatFraction() : undefined,
        });
        if (version !== motionVersion.current || !showing.current) return;
        scene.play(dismount && path ? "jump" : next, path ?? undefined);
        if (path) {
          perched.current = false;
          await invoke("run_companion_motion", { id: path.id });
          if (version === motionVersion.current) perched.current = next === "perch" || findSeat;
        }
      } else {
        await invoke("cancel_companion_motion");
        if (version === motionVersion.current) scene.play(next);
      }
    } catch {
      if (version === motionVersion.current && showing.current && avatar.current === scene)
        scene.play(next);
    }
  }, []);

  const perform = useCallback(
    (cue: PerformanceCue, prompt: string, reply: string, seconds?: number) => {
      avatar.current?.react(cue, reply, seconds);
      const { action, direction, extent } = motionForCue(cue, prompt);
      void move(action, direction, extent);
    },
    [move],
  );
  const conversation = useConversation(true, perform);
  const { stop, readMouth } = conversation;
  const { startingMic } = conversation;
  const activity = conversation.activity === "ready" ? remoteState : conversation.activity;
  const caption = conversation.caption || remoteCaption;

  useEffect(() => {
    if (!canvas.current) return;
    try {
      const scene = mountAvatar(canvas.current, native);
      let mounted = true;
      avatar.current = scene;
      scene.setVoiceMeter(() => readMouth() ?? remoteMouth.current);
      if (native) scene.setMotionFpsReporter(setMotionFps);
      void getSelectedModel()
        .then(async (selected) => {
          const file = selected ?? (await getDefaultModel());
          if (mounted && file && (await scene.loadModel(file)) && mounted) {
            setModel(file.name);
            setCustomModel(Boolean(selected));
          }
        })
        .catch(() => {
          if (mounted) setError("Luna couldn't restore your saved model.");
        })
        .finally(() => {
          if (mounted) setModelLoading(false);
        });
      return () => {
        mounted = false;
        scene.dispose();
        avatar.current = null;
      };
    } catch {
      setGraphicsError(true);
      setModelLoading(false);
    }
  }, [readMouth]);

  useEffect(() => {
    if (!native) return;
    const mode = listen<boolean>("luna-interactive", ({ payload }) => setInteractive(payload));
    const visibility = listen<boolean>("luna-visible", ({ payload }) => {
      showing.current = payload;
      setVisible(payload);
      avatar.current?.setVisible(payload);
      if (!payload) {
        motionVersion.current++;
        avatar.current?.play("stand");
        setAction("stand");
        setRemoteState("ready");
        setRemoteCaption("");
        remoteMouth.current = undefined;
        stop();
      }
    });
    const stage = listen<CoreStage>("luna-core-stage", ({ payload }) => {
      if (!showing.current) return;
      if (payload.type === "cue") {
        setRemoteCaption(payload.reply);
        perform(payload.cue, payload.prompt, payload.reply, payload.seconds);
      } else if (payload.type === "mouth") {
        remoteMouth.current = payload.mouth;
      } else if (payload.type === "attention") {
        setRemoteState(payload.state);
        if (payload.state === "ready") {
          remoteMouth.current = undefined;
          setRemoteCaption("");
        }
      }
    });
    return () => {
      void stage.then((unlisten) => unlisten());
      void mode.then((unlisten) => unlisten());
      void visibility.then((unlisten) => unlisten());
    };
  }, [perform, stop]);

  useEffect(() => {
    avatar.current?.setAttention(activity);
  }, [activity]);

  const idleMove = useCallback((next: MotionAction) => void move(next, 0, 0.85), [move]);
  useIdleMotion(
    visible && Boolean(model) && automatic && activity === "ready" && !(native && interactive),
    idleMove,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!input.trim() || activity !== "ready") return;
    void conversation.send(input.trim());
    setInput("");
  }

  const scene = (
    <div className="scene">
      <canvas
        ref={canvas}
        aria-label={model ? `Animated 3D model: ${model}` : "Luna's 3D viewport"}
      />
      {graphicsError && (
        <p className="graphics-error">3D rendering is unavailable on this device.</p>
      )}
      {caption && (
        <p className="caption" aria-live="polite">
          {caption}
        </p>
      )}
      {native && activity !== "ready" && (
        <p className="scene-status" role="status">
          {labels[activity]}
        </p>
      )}
    </div>
  );
  const controls = (
    <section className="controls" aria-label="Luna controls">
      <div className="activity" role="status">
        <span data-active={activity !== "ready"} />
        {labels[activity]}
      </div>
      {apiUrl ? (
        <>
          <form className="composer" onSubmit={submit}>
            <input
              aria-label="Message Luna"
              placeholder="Ask Luna…"
              value={input}
              maxLength={1200}
              onChange={(event) => setInput(event.target.value)}
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={!input.trim() || activity !== "ready" || startingMic}
            >
              <Send size={17} />
            </button>
            {activity === "ready" || activity === "listening" ? (
              <button
                type="button"
                aria-label={
                  activity === "listening" ? "Finish recording and send" : "Record a message"
                }
                disabled={startingMic}
                onClick={() => void conversation.record()}
              >
                {activity === "listening" ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
            ) : (
              <button type="button" aria-label="Stop reply" onClick={stop}>
                <Square size={15} />
              </button>
            )}
          </form>
        </>
      ) : (
        <p className="note">Open the Windows app to chat.</p>
      )}
      {(error || conversation.error || conversation.memoryNotice) && (
        <p className="error" role="alert">
          {error || conversation.error || conversation.memoryNotice}
        </p>
      )}
    </section>
  );
  const modelPicker = (
    <>
      <label className="model-input">
        <Upload size={14} /> Load VRM
        <input
          type="file"
          accept=".vrm"
          disabled={modelLoading || graphicsError}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file || !avatar.current) return;
            setError("");
            setModelLoading(true);
            try {
              if (file.size > 32 * 1024 * 1024) throw new Error("Choose a VRM smaller than 32 MB.");
              if (await avatar.current.loadModel(file)) {
                setModel(file.name);
                setCustomModel(true);
                await saveSelectedModel(file).catch(() => {
                  setError("Luna loaded this model but couldn't save it for next time.");
                });
              }
            } catch (failure) {
              setError(
                failure instanceof Error ? failure.message : "This model could not be loaded.",
              );
            } finally {
              setModelLoading(false);
            }
          }}
        />
      </label>
      {customModel && (
        <button
          type="button"
          className="text-button"
          disabled={modelLoading}
          onClick={async () => {
            setError("");
            setModelLoading(true);
            try {
              await saveSelectedModel();
              const file = await getDefaultModel();
              if (file && avatar.current) {
                if (await avatar.current.loadModel(file)) setModel(file.name);
              } else {
                avatar.current?.resetModel();
                setModel("");
              }
              setCustomModel(false);
            } catch {
              setError("Luna couldn't clear your saved model.");
            } finally {
              setModelLoading(false);
            }
          }}
        >
          Reset model
        </button>
      )}
    </>
  );

  async function savePreview() {
    if (!avatar.current) return;
    setSavingPreview(true);
    setError("");
    try {
      const blob = await avatar.current.capturePng();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${model.replace(/\.vrm$/i, "") || "Luna"}-4K.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Luna couldn't save the 4K preview.");
    } finally {
      setSavingPreview(false);
    }
  }

  const motionControls = (
    <div className="poses" aria-label="Avatar movement">
      {motions
        .filter(({ value }) => native || value !== "perch")
        .map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={action === value && ["stand", "sit", "cross", "perch"].includes(value)}
            disabled={!model}
            onClick={() => {
              setAutomatic(false);
              void move(value);
            }}
          >
            {label}
          </button>
        ))}
    </div>
  );

  if (native) {
    return (
      <main className="overlay">
        {scene}
        {interactive && (
          <div className="native-controls">
            <header
              onPointerDown={(event) => {
                if (event.button === 0) {
                  motionVersion.current++;
                  perched.current = false;
                  setAutomatic(false);
                  setAction("stand");
                  avatar.current?.play("stand");
                  void invoke("cancel_companion_motion").finally(() =>
                    getCurrentWindow().startDragging(),
                  );
                }
              }}
            >
              <Move size={15} /> Move Luna
            </header>
            {controls}
            <div className="native-model" title={model}>
              {modelPicker}
            </div>
            {model && motionControls}
            {model && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={automatic}
                  onChange={(event) => setAutomatic(event.target.checked)}
                />{" "}
                Roam automatically
              </label>
            )}
            {motionFps !== undefined && (
              <p className="motion-fps">Last movement: {motionFps} FPS</p>
            )}
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="preview">
      <header className="brand">
        <AudioLines size={18} /> LUNA <span>Desktop companion</span>
      </header>
      <div className="preview-grid">
        <section className="intro">
          <p className="eyebrow">3D preview</p>
          <h1>
            Luna, by
            <br /> your side.
          </h1>
          <p className="description">
            Try walking, jumping, and sitting with crossed legs in the preview. On Windows, Luna can
            also move around your desktop and perch on open windows.
          </p>
          {motionControls}
          <label className="toggle">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(event) => setAutomatic(event.target.checked)}
            />{" "}
            Roam automatically
          </label>
          <div className="preview-tools" aria-label="Preview framing and export">
            <button
              type="button"
              aria-pressed={closeUp}
              disabled={graphicsError || !model}
              onClick={() => {
                avatar.current?.setCloseUp(!closeUp);
                setCloseUp(!closeUp);
              }}
            >
              Close-up
            </button>
            <button
              type="button"
              disabled={graphicsError || !model || modelLoading || savingPreview}
              onClick={() => void savePreview()}
            >
              <Download size={14} /> {savingPreview ? "Saving…" : "Save 4K PNG"}
            </button>
          </div>
          {controls}
        </section>
        <section className="stage" aria-label="3D model preview">
          {scene}
          <footer>
            <span>{model || "Choose a VRM model"}</span>
            {modelPicker}
          </footer>
        </section>
      </div>
      <a className="console-link" href="/">
        Open Luna Core <ArrowUpRight size={15} />
      </a>
    </main>
  );
}
