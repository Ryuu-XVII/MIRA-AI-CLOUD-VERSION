import { invoke, isTauri } from "@tauri-apps/api/core";
import type { PerformanceCue } from "./performance";

export type Turn = { role: "user" | "model"; text: string };
export const visemeNames = ["aa", "ih", "ou", "ee", "oh"] as const;
export type Visemes = [number, number, number, number, number];
type MouthKey = { start: number; end: number; shape: number };

export async function readSpeech(response: Response) {
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    return { audio: await response.arrayBuffer(), keys: [] as MouthKey[], align: undefined };
  }
  const data = (await response.json()) as {
    audio_base64: string;
    alignment?: unknown;
    normalized_alignment?: unknown;
  };
  const sound = Uint8Array.from(atob(data.audio_base64), (character) => character.charCodeAt(0));
  const timing = (data.normalized_alignment ?? data.alignment) as
    | {
        characters?: string[];
        character_start_times_seconds?: number[];
        character_end_times_seconds?: number[];
      }
    | null
    | undefined;
  const keys: MouthKey[] = [];
  const characters = timing?.characters;
  if (Array.isArray(characters)) {
    for (let index = 0; index < Math.min(characters.length, 4800); index++) {
      const start = timing?.character_start_times_seconds?.[index];
      const end = timing?.character_end_times_seconds?.[index];
      if (
        typeof start !== "number" ||
        typeof end !== "number" ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end < start ||
        start < (keys.at(-1)?.start ?? 0)
      )
        continue;
      const letter = String(characters[index])
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
      const pair = letter + String(characters[index + 1] ?? "").toLowerCase();
      let shape = -2;
      if (/^[mpbfv\s.,!?]$/.test(letter)) shape = -1;
      else if (/^(oo|ou|ow|u|w)/.test(pair)) shape = 2;
      else if (/^(ee|ea|ei|e)/.test(pair)) shape = 3;
      else if (letter === "o") shape = 4;
      else if (/^[iy]$/.test(letter)) shape = 1;
      else if (letter === "a") shape = 0;
      keys.push({ start, end, shape });
    }
  }
  const align = characters?.join("");
  return {
    audio: sound.buffer,
    keys,
    align:
      align && timing?.character_start_times_seconds
        ? { text: align, starts: timing.character_start_times_seconds }
        : undefined,
  };
}

export function alignPerformance(
  cue: PerformanceCue,
  speech: Awaited<ReturnType<typeof readSpeech>>,
) {
  const { align } = speech;
  if (!align || !cue.beats?.length) return cue;
  const beats = cue.beats.map((beat) => {
    const index = align.text.indexOf(beat.phrase);
    const seconds = align.starts[index];
    return index >= 0 && Number.isFinite(seconds) && seconds >= 0
      ? { ...beat, spokenAt: seconds }
      : beat;
  });
  return { ...cue, beats };
}

export const apiUrl = isTauri() ? "http://127.0.0.1:5175/api/luna/companion" : "";

export type VoiceProvider = "inworld" | "elevenlabs";
export type VoiceProviders = Record<VoiceProvider, boolean> & { inworldVoice: string };
const voiceProviderKey = "luna-voice-provider";

export function readVoiceProvider(): VoiceProvider | undefined {
  try {
    const value = localStorage.getItem(voiceProviderKey);
    if (value === "inworld" || value === "elevenlabs") return value;
  } catch {
    // Storage can be unavailable in preview environments.
  }
}

export function saveVoiceProvider(provider: VoiceProvider) {
  localStorage.setItem(voiceProviderKey, provider);
}

async function requestLocal(action: string, signal: AbortSignal, body?: object | Blob) {
  if (!apiUrl) throw new Error("Open Luna on Windows to use chat and voice.");
  let token: string;
  try {
    token = await invoke<string>("local_api_token");
  } catch (error) {
    throw new Error(typeof error === "string" ? error : "Luna's local connection is unavailable.");
  }
  const isAudio = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/${action}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined && { "Content-Type": isAudio ? body.type : "application/json" }),
      },
      body: body === undefined || isAudio ? body : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    signal.throwIfAborted();
    throw new Error("Luna couldn't reach the local backend.");
  }

  if (!response.ok) {
    const detail: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(detail.error || `Luna could not complete the request (${response.status}).`);
  }
  return response;
}

export function requestVoice(
  action: "chat" | "speech" | "transcribe",
  body: object | Blob,
  signal: AbortSignal,
) {
  return requestLocal(action, signal, body);
}

export async function loadConversationMemory(signal: AbortSignal) {
  return (await (await requestLocal("memory", signal)).json()) as { messages: Turn[] };
}

export async function loadVoiceProviders(signal: AbortSignal): Promise<VoiceProviders> {
  return (await requestLocal("voice-providers", signal)).json();
}

export function createVoicePlayer() {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.32;
  analyser.connect(context.destination);
  const samples = new Uint8Array(analyser.fftSize);
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  const mouth: Visemes = [0, 0, 0, 0, 0];
  let source: AudioBufferSourceNode | undefined;
  let startedAt = 0;
  let keys: MouthKey[] = [];
  let cursor = 0;
  let lastSample = -Infinity;
  let voiced = false;

  function band(low: number, high: number) {
    const start = Math.ceil((low * analyser.fftSize) / context.sampleRate);
    const end = Math.min(
      spectrum.length,
      Math.ceil((high * analyser.fftSize) / context.sampleRate),
    );
    let peak = 0;
    for (let index = start; index < end; index++) peak = Math.max(peak, spectrum[index]);
    return Math.max(0, (peak - 45) / 210);
  }

  return {
    resume: () => context.resume(),
    mouth: (): Visemes | undefined => {
      if (!source) return;
      const now = context.currentTime;
      if (now - lastSample < 0.012) return voiced ? mouth : undefined;
      lastSample = now;
      analyser.getByteTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += ((sample - 128) / 128) ** 2;
      const level = Math.min(1, Math.max(0, Math.sqrt(energy / samples.length) * 5.3 - 0.045));
      voiced = level > 0.025;
      if (!voiced) return;
      mouth.fill(0);
      const time = now - startedAt - (context.outputLatency || 0);
      while (cursor < keys.length && keys[cursor].end < time - 0.075) cursor++;
      let closure = 0;
      for (let index = cursor; index < keys.length && keys[index].start < time + 0.07; index++) {
        const { start, end, shape } = keys[index];
        const blend = Math.min(1, (time - start + 0.07) / 0.07, (end + 0.075 - time) / 0.075);
        if (shape === -1 && time >= start && time <= end) closure = 0.9;
        if (shape >= 0 && blend > 0) mouth[shape] = Math.max(mouth[shape], blend * level);
      }
      let sum = mouth.reduce((total, strength) => total + strength, 0);
      if (sum < level * 0.36 && closure === 0) {
        analyser.getByteFrequencyData(spectrum);
        const low = band(240, 520);
        const open = band(530, 1050);
        const bright = band(1600, 3150);
        mouth[0] += open * (1 - bright * 0.58) * level * 0.74;
        mouth[1] += bright * low * level * 0.38;
        mouth[2] += low * (1 - open) * level * 0.48;
        mouth[3] += bright * (0.27 + open * 0.25) * level;
        mouth[4] += low * open * (1 - bright) * level * 0.54;
        sum = mouth.reduce((total, strength) => total + strength, 0);
      }
      const gain = (1 - closure) / Math.max(1, sum);
      for (let index = 0; index < mouth.length; index++) mouth[index] *= gain;
      return mouth;
    },
    async play(
      { audio, keys: timing }: Awaited<ReturnType<typeof readSpeech>>,
      signal: AbortSignal,
      onStart: (seconds: number) => void,
    ) {
      const buffer = await context.decodeAudioData(audio);
      signal.throwIfAborted();
      await context.resume();
      signal.throwIfAborted();
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(analyser);
      source = node;
      keys = timing;
      cursor = 0;
      lastSample = -Infinity;
      await new Promise<void>((resolve, reject) => {
        const stop = () => node.stop();
        node.onended = () => {
          signal.removeEventListener("abort", stop);
          node.disconnect();
          if (source === node) source = undefined;
          resolve();
        };
        try {
          startedAt = context.currentTime;
          node.start();
          signal.addEventListener("abort", stop, { once: true });
          onStart(buffer.duration);
        } catch (error) {
          node.disconnect();
          if (source === node) source = undefined;
          reject(error);
        }
      });
      signal.throwIfAborted();
    },
    close() {
      source?.stop();
      return context.close();
    },
  };
}
