import { useCallback, useEffect, useRef, useState } from "react";
import { readPerformance, type PerformanceCue } from "./performance";
import { openLiveMicrophone } from "./live-microphone";
import {
  apiUrl,
  alignPerformance,
  createVoicePlayer,
  loadConversationMemory,
  readSpeech,
  readVoiceProvider,
  requestVoice,
  type Turn,
} from "./voice";

export type Activity = "ready" | "listening" | "thinking" | "speaking";
type Performance = (cue: PerformanceCue, prompt: string, reply: string, seconds?: number) => void;

export function useConversation(voiceEnabled: boolean, perform: Performance, restore = false) {
  const [activity, setActivity] = useState<Activity>("ready");
  const [voicePhase, setVoicePhase] = useState<"transcribing" | "preparing">();
  const [messages, setMessages] = useState<Turn[]>([]);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");
  const [startingMic, setStartingMic] = useState(false);
  const [liveActive, setLiveActive] = useState(false);
  const [memoryLoading, setMemoryLoading] = useState(restore && Boolean(apiUrl));
  const [memoryNotice, setMemoryNotice] = useState("");
  const history = useRef<Turn[]>([]);
  const request = useRef<AbortController | null>(null);
  const restoreRequest = useRef<AbortController | null>(null);
  const player = useRef<ReturnType<typeof createVoicePlayer> | null>(null);
  const capture = useRef<((submit: boolean) => void) | null>(null);
  const liveMic = useRef<Awaited<ReturnType<typeof openLiveMicrophone>> | null>(null);
  const listenAgain = useRef<number | undefined>(undefined);
  const micVersion = useRef(0);
  const performRef = useRef(perform);
  performRef.current = perform;
  const voiceRef = useRef(voiceEnabled);
  voiceRef.current = voiceEnabled;

  const stop = useCallback(() => {
    micVersion.current++;
    capture.current?.(false);
    window.clearTimeout(listenAgain.current);
    liveMic.current?.close();
    liveMic.current = null;
    request.current?.abort();
    request.current = null;
    setStartingMic(false);
    setLiveActive(false);
    setCaption("");
    setActivity("ready");
    setVoicePhase(undefined);
  }, []);

  const reset = useCallback(() => {
    stop();
    restoreRequest.current?.abort();
    setMemoryLoading(false);
    history.current = [];
    setMessages([]);
    setError("");
  }, [stop]);

  useEffect(() => {
    const recordingVersion = micVersion;
    return () => {
      recordingVersion.current++;
      request.current?.abort();
      capture.current?.(false);
      window.clearTimeout(listenAgain.current);
      liveMic.current?.close();
    };
  }, []);

  useEffect(() => {
    if (!restore || !apiUrl) return;
    const controller = new AbortController();
    restoreRequest.current = controller;
    void loadConversationMemory(controller.signal)
      .then(({ messages: saved }) => {
        controller.signal.throwIfAborted();
        history.current = saved.slice(-8);
        setMessages(saved);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMemoryNotice("Firestore memory couldn't be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setMemoryLoading(false);
      });
    return () => controller.abort();
  }, [restore]);

  useEffect(
    () => () => {
      void player.current?.close();
    },
    [],
  );

  const readMouth = useCallback(() => player.current?.mouth(), []);

  async function send(value: string | Blob, liveTurn = false) {
    if (!apiUrl || request.current || memoryLoading) return;
    const controller = new AbortController();
    request.current = controller;
    setActivity("thinking");
    setVoicePhase(typeof value === "string" ? undefined : "transcribing");
    const provider = readVoiceProvider();
    setError("");
    setCaption("");
    try {
      const audio = liveTurn || voiceEnabled ? (player.current ??= createVoicePlayer()) : undefined;
      // Unlock playback during the interaction without making text depend on audio.
      void audio?.resume().catch(() => {});
      const text =
        typeof value === "string"
          ? value
          : (
              (await (await requestVoice("transcribe", value, controller.signal)).json()) as {
                text: string;
              }
            ).text;
      controller.signal.throwIfAborted();
      const prompt = text.trim();
      setVoicePhase(undefined);
      if (!prompt) {
        if (liveTurn) return;
        throw new Error("I didn't catch that. Please try again.");
      }
      const sent: Turn = { role: "user", text: prompt };
      setMessages((previous) => [...previous, sent]);
      const response = await requestVoice(
        "chat",
        {
          text: prompt,
          history: history.current,
          performance: true,
        },
        controller.signal,
      );
      const result = (await response.json()) as { text: string; memorySaved?: boolean };
      const reply = result.text;
      const cue = readPerformance(result, reply, prompt);
      controller.signal.throwIfAborted();
      const received: Turn = { role: "model", text: reply };
      history.current = [...history.current, sent, received].slice(-8);
      setMessages((previous) => [...previous, received]);
      setMemoryNotice(
        result.memorySaved === false ? "Luna replied, but Firestore couldn't save this turn." : "",
      );
      setCaption(reply);
      let acted = false;
      const act = (seconds?: number, spokenCue = cue) => {
        if (acted) return;
        acted = true;
        performRef.current(spokenCue, prompt, reply, seconds);
      };
      if (audio && (liveTurn || voiceRef.current)) {
        try {
          setVoicePhase("preparing");
          const speech = await requestVoice(
            "speech",
            { text: reply, timing: true, provider, live: liveTurn },
            controller.signal,
          );
          const recording = await readSpeech(speech);
          controller.signal.throwIfAborted();
          if (!liveTurn && !voiceRef.current) {
            act();
            return;
          }
          await audio.play(recording, controller.signal, (seconds) => {
            setVoicePhase(undefined);
            setActivity("speaking");
            act(seconds, alignPerformance(cue, recording));
          });
        } catch (failure) {
          if (!controller.signal.aborted) act();
          throw failure;
        }
      } else {
        act();
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Luna could not respond.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setVoicePhase(undefined);
        if (!liveTurn) setActivity("ready");
      }
    }
  }

  async function startLive() {
    if (!apiUrl || memoryLoading || startingMic || activity !== "ready" || liveActive) return;
    const version = ++micVersion.current;
    setLiveActive(true);
    setStartingMic(true);
    setError("");
    setCaption("");
    try {
      void (player.current ??= createVoicePlayer()).resume().catch(() => {});
      const microphone = await openLiveMicrophone(
        (recording) => {
          if (version !== micVersion.current) return;
          void send(recording, true).finally(() => {
            if (version !== micVersion.current) return;
            listenAgain.current = window.setTimeout(() => {
              if (version !== micVersion.current) return;
              liveMic.current?.listen();
              setActivity("listening");
            }, 190);
          });
        },
        () => {
          if (version !== micVersion.current) return;
          stop();
          setError("Live Talk lost access to the microphone.");
        },
      );
      if (version !== micVersion.current) {
        microphone.close();
        return;
      }
      liveMic.current = microphone;
      microphone.listen();
      setActivity("listening");
    } catch {
      if (version !== micVersion.current) return;
      setLiveActive(false);
      setError("Live Talk couldn't open the microphone. Check your microphone permissions.");
    } finally {
      if (version === micVersion.current) setStartingMic(false);
    }
  }

  function interruptReply() {
    request.current?.abort();
  }

  async function record() {
    if (liveActive) return;
    if (activity === "listening") {
      capture.current?.(true);
      return;
    }
    if (!apiUrl || memoryLoading || startingMic || activity !== "ready") return;
    const version = ++micVersion.current;
    setStartingMic(true);
    setError("");
    let stream: MediaStream | undefined;
    try {
      if (voiceEnabled) void (player.current ??= createVoicePlayer()).resume().catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tracks = stream.getTracks();
      if (version !== micVersion.current) {
        tracks.forEach((track) => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      if (!mimeType) throw new Error("This device has no supported recording format.");
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48_000 });
      const chunks: Blob[] = [];
      let submit = true;
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onstop = () => {
        tracks.forEach((track) => track.stop());
        if (version !== micVersion.current) return;
        setActivity("ready");
        if (submit) void send(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => {
        capture.current?.(false);
        setActivity("ready");
        setError("The microphone stopped recording.");
      };
      const timer = window.setTimeout(() => capture.current?.(true), 15000);
      capture.current = (sendRecording) => {
        clearTimeout(timer);
        submit = sendRecording;
        capture.current = null;
        if (recorder.state !== "inactive") recorder.stop();
        tracks.forEach((track) => track.stop());
      };
      recorder.start();
      setActivity("listening");
      setCaption("");
    } catch {
      capture.current?.(false);
      stream?.getTracks().forEach((track) => track.stop());
      if (version === micVersion.current)
        setError("Luna couldn't open the microphone. Check its permissions and try again.");
    } finally {
      if (version === micVersion.current) setStartingMic(false);
    }
  }

  return {
    activity,
    voicePhase,
    messages,
    caption,
    error,
    startingMic,
    liveActive,
    send,
    record,
    startLive,
    interruptReply,
    stop,
    reset,
    readMouth,
    memoryLoading,
    memoryNotice,
  };
}
