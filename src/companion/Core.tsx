import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowDownRight,
  ArrowUpRight,
  AudioLines,
  Box,
  ChevronRight,
  Command,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { mountAvatar } from "./avatar";
import { useConversation } from "./conversation";
import { motionForCue, type CoreStage, type PerformanceCue } from "./performance";
import {
  apiUrl,
  loadVoiceProviders,
  readVoiceProvider,
  saveVoiceProvider,
  type VoiceProvider,
  type VoiceProviders,
} from "./voice";
import "./core.css";

const BrowserAvatar = lazy(() =>
  import("./BrowserAvatar").then(({ BrowserAvatar }) => ({ default: BrowserAvatar })),
);
const desktop = isTauri();
const statusText = {
  ready: "Standing by",
  thinking: "Processing",
  listening: "Listening",
  speaking: "Speaking",
};
const prompts = [
  { label: "Plan my day", text: "Help me plan a focused day." },
  { label: "Think it through", text: "Help me think through a decision." },
  { label: "Say hello", text: "Hey Luna, introduce yourself." },
];

function readPreference(key: string, fallback: boolean) {
  try {
    const value = localStorage.getItem(key) ?? localStorage.getItem(key.replace(/^luna-/, "mira-"));
    return value === null ? fallback : value === "true";
  } catch {
    return fallback;
  }
}

function writePreference(key: string, enabled: boolean) {
  try {
    localStorage.setItem(key, String(enabled));
  } catch {
    /* Storage may be disabled. */
  }
}

function sendStage(payload: CoreStage) {
  return invoke("send_core_stage", { payload }).catch(() => {});
}

export function Core() {
  const [voice, setVoice] = useState(() => readPreference("luna-voice-replies", true));
  const [luna, setLuna] = useState(() => !desktop && readPreference("luna-browser-avatar", false));
  const [toggleBusy, setToggleBusy] = useState(desktop);
  const [toggleError, setToggleError] = useState("");
  const [draft, setDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceProvider, setVoiceProvider] = useState(readVoiceProvider);
  const [voiceProviders, setVoiceProviders] = useState<VoiceProviders>();
  const [voiceProviderError, setVoiceProviderError] = useState("");
  const preview = useRef<ReturnType<typeof mountAvatar> | null>(null);
  const composer = useRef<HTMLInputElement>(null);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const dialogElement = useRef<HTMLDialogElement>(null);
  const onScene = useCallback((scene: ReturnType<typeof mountAvatar> | null) => {
    preview.current = scene;
  }, []);

  const perform = (cue: PerformanceCue, prompt: string, reply: string, seconds?: number) => {
    if (desktop && luna) {
      void sendStage({ type: "cue", cue, prompt, reply, seconds });
    } else {
      const { action, direction, extent } = motionForCue(cue, prompt);
      preview.current?.react(cue, reply, seconds);
      preview.current?.play(action, undefined, direction, extent);
    }
  };
  const conversation = useConversation(voice, perform, true);
  const { activity, readMouth, messages, startingMic, liveActive, memoryLoading, memoryNotice } =
    conversation;
  const ready = Boolean(apiUrl) && !memoryLoading;
  const busy = activity !== "ready" || startingMic;

  useEffect(() => {
    if (!desktop) return;
    let mounted = true;
    const subscription = listen<boolean>("luna-companion-enabled", ({ payload }) => {
      if (mounted) setLuna(payload);
    });
    void subscription
      .then(() => invoke<boolean>("companion_enabled"))
      .then((visible) => {
        if (mounted) setLuna(visible);
      })
      .catch(() => {
        if (mounted) setToggleError("Couldn’t connect to the desktop overlay.");
      })
      .finally(() => {
        if (mounted) setToggleBusy(false);
      });
    return () => {
      mounted = false;
      void subscription.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!desktop || !luna) return;
    void sendStage({ type: "attention", state: activity });
    if (activity !== "speaking") return;
    let pending = false;
    const timer = window.setInterval(() => {
      if (pending) return;
      pending = true;
      void sendStage({ type: "mouth", mouth: readMouth() }).finally(() => {
        pending = false;
      });
    }, 36);
    return () => {
      clearInterval(timer);
      void sendStage({ type: "mouth" });
    };
  }, [activity, luna, readMouth]);

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  useEffect(() => {
    const element = dialogElement.current;
    if (settingsOpen && element && !element.open) element.showModal();
    else if (!settingsOpen && element?.open) element.close();
  }, [settingsOpen]);

  useEffect(() => {
    if (!settingsOpen || !desktop) return;
    const controller = new AbortController();
    setVoiceProviders(undefined);
    setVoiceProviderError("");
    void loadVoiceProviders(controller.signal)
      .then((providers) => {
        if (!controller.signal.aborted) setVoiceProviders(providers);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setVoiceProviderError("Couldn’t check the local voice providers.");
      });
    return () => controller.abort();
  }, [settingsOpen]);

  function selectVoiceProvider(provider: VoiceProvider) {
    try {
      saveVoiceProvider(provider);
      setVoiceProvider(provider);
      setVoiceProviderError("");
    } catch {
      setVoiceProviderError("Couldn’t save your voice preference.");
    }
  }

  const selectedVoiceProvider =
    voiceProvider ?? (voiceProviders?.inworld ? "inworld" : "elevenlabs");

  async function toggleLuna() {
    if (toggleBusy) return;
    setToggleError("");
    if (!desktop) {
      setLuna(!luna);
      writePreference("luna-browser-avatar", !luna);
      return;
    }
    setToggleBusy(true);
    try {
      const result = await invoke<boolean>("companion_enabled", { enabled: !luna });
      setLuna(result);
      if (result === luna) setToggleError("The desktop overlay couldn’t change state.");
    } catch {
      setToggleError("Couldn’t change the desktop overlay.");
    } finally {
      setToggleBusy(false);
    }
  }

  function toggleVoice() {
    if (liveActive) return;
    const next = !voice;
    if (!next && activity === "speaking") conversation.stop();
    setVoice(next);
    writePreference("luna-voice-replies", next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || busy || liveActive || !ready) return;
    void conversation.send(draft);
    setDraft("");
  }

  function newConversation() {
    conversation.reset();
    setDraft("");
    composer.current?.focus();
  }

  const session = messages.find((message) => message.role === "user")?.text ?? "New conversation";
  const voices = liveActive || voice ? "Voice replies on" : "Voice replies off";
  const lunaState = toggleBusy
    ? "Connecting"
    : luna
      ? desktop
        ? "On your desktop"
        : "In this window"
      : desktop
        ? "In her sandbox"
        : "Hidden";

  return (
    <main className="core" data-activity={activity}>
      <header className="core-top">
        <div className="core-brand">
          <span className="core-mark">
            <Command size={22} strokeWidth={1.85} />
          </span>
          <span>
            LUNA<span className="brand-slash">/</span>CORE
          </span>
        </div>
        <div className="core-breadcrumb">
          <span>Workspace</span>
          <ChevronRight size={13} />
          <strong>Conversation</strong>
        </div>
        <div className="core-top-actions">
          <button
            type="button"
            className="core-icon"
            aria-label={voices}
            aria-pressed={voice || liveActive}
            disabled={liveActive}
            onClick={toggleVoice}
          >
            {voice || liveActive ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <span className="core-account">
            <span />
            {desktop ? "Local" : "Preview"}
          </span>
        </div>
      </header>

      <div className="core-grid">
        <nav className="core-rail" aria-label="Workspace">
          <button type="button" className="core-new" onClick={newConversation}>
            <Plus size={18} /> New conversation
          </button>
          <div className="core-session-group">
            <span className="core-mono rail-caption">CURRENT SESSION</span>
            <div className="core-session" title={session}>
              <MessageSquare size={17} />
              <span>{session}</span>
            </div>
          </div>
          <div className="core-rail-bottom">
            <button type="button" className="core-settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 size={17} /> Settings
            </button>
            <div className="core-platform">
              <Radio size={14} /> {desktop ? "Windows app" : "Browser preview"}
            </div>
          </div>
        </nav>

        <section className="core-chat" aria-label="Conversation">
          <div className="core-channel">
            <span className="core-mono">
              <Radio size={15} /> CONVERSATION
            </span>
            <span className="core-channel-status" role="status">
              <i />
              {liveActive && startingMic
                ? "Opening microphone"
                : conversation.voicePhase === "transcribing"
                  ? "Transcribing"
                  : conversation.voicePhase === "preparing"
                    ? "Preparing voice"
                    : statusText[activity]}
            </span>
          </div>
          <div className="core-log">
            {messages.length ? (
              <div className="core-transcript" role="log" aria-label="Messages" aria-live="polite">
                {messages.map((message, index) => (
                  <article
                    className="core-message"
                    key={index}
                    data-luna={message.role === "model"}
                  >
                    <span className="core-message-icon">
                      {message.role === "model" ? (
                        <Command size={17} />
                      ) : (
                        <ArrowDownRight size={17} />
                      )}
                    </span>
                    <div>
                      <h2>{message.role === "model" ? "Luna" : "You"}</h2>
                      <p>{message.text}</p>
                    </div>
                  </article>
                ))}
                {activity === "thinking" && (
                  <p className="core-processing" role="status">
                    {conversation.voicePhase === "transcribing"
                      ? "Transcribing your speech…"
                      : conversation.voicePhase === "preparing"
                        ? "Preparing Luna’s voice…"
                        : "Luna is thinking…"}
                  </p>
                )}
                <div ref={transcriptEnd} />
              </div>
            ) : (
              <div className="core-welcome">
                <span className="core-welcome-glyph" aria-hidden="true">
                  <Command size={32} strokeWidth={1.2} />
                </span>
                <h1>
                  Talk to{" "}
                  <em>
                    Luna<span>.</span>
                  </em>
                </h1>
                <p>
                  Type a message or use your microphone. Luna can join you on the desktop whenever
                  you want.
                </p>
                <div className="core-prompts" aria-label="Conversation starters">
                  {prompts.map(({ label, text }) => (
                    <button
                      type="button"
                      key={label}
                      onClick={() => {
                        setDraft(text);
                        composer.current?.focus();
                      }}
                    >
                      {label}
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="core-compose-area">
            {conversation.error && (
              <p className="core-error" role="alert">
                {conversation.error}
              </p>
            )}
            {memoryNotice && (
              <p className="core-error" role="status">
                {memoryNotice}
              </p>
            )}
            <form className="core-compose" onSubmit={submit}>
              <input
                ref={composer}
                aria-label="Message Luna"
                value={draft}
                readOnly={liveActive}
                maxLength={1200}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  liveActive
                    ? startingMic
                      ? "Opening microphone…"
                      : activity === "listening"
                        ? "Listening…"
                        : "Luna is replying…"
                    : activity === "listening"
                      ? "Listening…"
                      : "Message Luna…"
                }
              />
              {liveActive ? (
                (activity === "thinking" || activity === "speaking") && (
                  <button
                    type="button"
                    className="core-icon core-mic"
                    aria-label="Interrupt reply"
                    title="Interrupt reply"
                    onClick={conversation.interruptReply}
                  >
                    <Square size={17} />
                  </button>
                )
              ) : busy && activity !== "listening" && !startingMic ? (
                <button
                  type="button"
                  className="core-icon core-mic"
                  aria-label="Stop reply"
                  onClick={conversation.stop}
                >
                  <Square size={17} />
                </button>
              ) : (
                <button
                  type="button"
                  className="core-icon core-mic"
                  disabled={!ready || startingMic}
                  aria-label={activity === "listening" ? "Send recording" : "Record voice message"}
                  aria-pressed={activity === "listening"}
                  onClick={() => void conversation.record()}
                >
                  {activity === "listening" ? <MicOff size={19} /> : <Mic size={19} />}
                </button>
              )}
              <button
                type="button"
                className="core-live"
                aria-pressed={liveActive}
                aria-label={liveActive ? "End Live Talk" : "Start Live Talk"}
                disabled={!liveActive && (!ready || busy)}
                onClick={() => {
                  if (liveActive) conversation.stop();
                  else void conversation.startLive();
                }}
              >
                {liveActive ? <Square size={15} /> : <AudioLines size={17} />}
                <span>{liveActive ? "End live talk" : "Live talk"}</span>
              </button>
              {!liveActive && (
                <button
                  type="submit"
                  className="core-send"
                  aria-label="Send message"
                  disabled={busy || !ready || !draft.trim()}
                >
                  <Send size={17} />
                </button>
              )}
            </form>
            <div className="core-compose-meta">
              <span>
                {!desktop
                  ? "Open the Windows app to chat"
                  : liveActive
                    ? startingMic
                      ? "Waiting for the microphone"
                      : "Speak, then pause for Luna to reply"
                    : memoryLoading
                      ? "Loading Firestore memory?"
                      : "Enter to send"}
              </span>
              <span>
                <AudioLines size={13} /> {voices}
              </span>
            </div>
          </div>
        </section>

        <aside className="core-side" aria-label="Luna companion">
          <header>
            <span className="core-mono">
              <Box size={15} /> COMPANION
            </span>
            <span className="core-side-type">3D</span>
          </header>
          <div className="core-stage" data-active={luna} data-activity={activity}>
            {desktop && toggleBusy ? (
              <p className="core-stage-load">Switching Luna’s view…</p>
            ) : (desktop ? !luna : luna) ? (
              <Suspense fallback={<p className="core-stage-load">Loading 3D preview…</p>}>
                <BrowserAvatar
                  activity={activity}
                  readMouth={readMouth}
                  onScene={onScene}
                  sandbox={desktop}
                />
              </Suspense>
            ) : (
              <p className="core-stage-away">
                {desktop ? "Luna is on your desktop." : "Luna’s preview is hidden."}
              </p>
            )}
            <span className="stage-corner top-left" aria-hidden="true" />
            <span className="stage-corner top-right" aria-hidden="true" />
            <span className="stage-corner bottom-left" aria-hidden="true" />
            <span className="stage-corner bottom-right" aria-hidden="true" />
          </div>
          <div className="luna-control">
            <div>
              <h2>Luna</h2>
              <span data-enabled={desktop || luna} role="status">
                <i />
                {lunaState}
              </span>
            </div>
            <button
              type="button"
              className="core-switch"
              role="switch"
              aria-checked={luna}
              aria-label={desktop ? "Luna desktop overlay" : "Luna 3D model"}
              disabled={toggleBusy}
              onClick={() => void toggleLuna()}
            >
              <span />
            </button>
          </div>
          <p className="core-side-hint">
            {desktop ? "Float on the desktop or stay in the sandbox." : "Show Luna in the preview."}
          </p>
          {toggleError && (
            <p className="core-error" role="alert">
              {toggleError}
            </p>
          )}
        </aside>
      </div>

      <dialog
        ref={dialogElement}
        className="core-dialog"
        onClose={() => setSettingsOpen(false)}
        aria-labelledby="core-dialog-title"
      >
        <header>
          <h2 id="core-dialog-title">Settings</h2>
          <button
            type="button"
            className="core-icon"
            aria-label="Close dialog"
            onClick={() => setSettingsOpen(false)}
          >
            <X size={19} />
          </button>
        </header>
        <div className="core-settings-list">
          <button type="button" onClick={toggleVoice} disabled={liveActive}>
            {voice || liveActive ? <Volume2 size={18} /> : <VolumeX size={18} />} Voice replies{" "}
            <span>{liveActive ? "On in Live Talk" : voice ? "On" : "Off"}</span>
          </button>
          {desktop && (
            <fieldset className="core-voice-providers">
              <legend>Voice provider</legend>
              <label>
                <input
                  type="radio"
                  name="voice-provider"
                  checked={selectedVoiceProvider === "inworld"}
                  onChange={() => selectVoiceProvider("inworld")}
                  disabled={!voiceProviders?.inworld}
                />
                <span>
                  Inworld AI <small>{voiceProviders?.inworldVoice ?? "Asuka"}</small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name="voice-provider"
                  checked={selectedVoiceProvider === "elevenlabs"}
                  onChange={() => selectVoiceProvider("elevenlabs")}
                  disabled={!voiceProviders?.elevenlabs}
                />
                <span>
                  ElevenLabs <small>Current voice</small>
                </span>
              </label>
              {voiceProviders && !voiceProviders.inworld && (
                <p>
                  Add <code>INWORLD_API_KEY</code> to <code>.env</code> and restart the local
                  backend to enable Inworld.
                </p>
              )}
              {!voiceProviders && !voiceProviderError && (
                <p role="status">Checking voice providers…</p>
              )}
              {voiceProviderError && <p role="alert">{voiceProviderError}</p>}
            </fieldset>
          )}
        </div>
      </dialog>
    </main>
  );
}
