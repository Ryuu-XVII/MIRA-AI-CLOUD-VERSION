export const moods = [
  "neutral",
  "happy",
  "excited",
  "sad",
  "surprised",
  "concerned",
  "annoyed",
] as const;
export const actions = [
  "none",
  "stand",
  "walk",
  "jump",
  "sit",
  "cross",
  "perch",
  "wave",
  "nod",
  "shrug",
  "stretch",
  "doze",
] as const;

export const speechGestures = [
  "affirm",
  "explain",
  "reassure",
  "celebrate",
  "startle",
  "doubt",
  "greet",
] as const;
export type SpeechGesture = (typeof speechGestures)[number];
export type Mood = (typeof moods)[number];
export type Action = (typeof actions)[number];
export type MotionAction = Action | "look" | "sigh";
type Beat = { phrase: string; gesture: SpeechGesture; intensity: number; spokenAt?: number };
export type PerformanceCue = { mood: Mood; action: Action; intensity: number; beats?: Beat[] };
export type SpeechBeat = { at: number; gesture: SpeechGesture; intensity: number };
export const neutralCue: PerformanceCue = { mood: "neutral", action: "none", intensity: 0.5 };
import type { Visemes } from "./voice";

export type CoreStage =
  | { type: "cue"; cue: PerformanceCue; prompt: string; reply: string; seconds?: number }
  | { type: "mouth"; mouth?: Visemes }
  | { type: "attention"; state: "ready" | "listening" | "thinking" | "speaking" };

export function motionForCue(cue: PerformanceCue, prompt: string) {
  const direction = /\b(?:to the |go |walk |jump )left\b/i.test(prompt)
    ? -1
    : /\b(?:to the |go |walk |jump )right\b/i.test(prompt)
      ? 1
      : 0;
  return { action: cue.action, direction, extent: 0.85 + cue.intensity * 0.6 } as const;
}

const requests: Array<[Action, RegExp]> = [
  ["perch", /\b(?:sit|perch|hop)\b.{0,38}\b(?:app|window|taskbar|ledge|screen edge)\b/i],
  ["cross", /\b(?:cross(?:ed)? (?:your|her|the) legs|sit cross[- ]legged)\b/i],
  ["jump", /\b(?:jump|hop|leap)(?: around| up| for joy)?\b/i],
  ["walk", /\b(?:walk|stroll|wander|pace)\b|\bmove (?:around|over|across|left|right|to)\b/i],
  ["stand", /\bstand up\b/i],
  ["sit", /\bsit(?: down)?\b/i],
  ["wave", /\bwave\b/i],
  ["nod", /\bnod\b/i],
  ["shrug", /\bshrug\b/i],
  ["stretch", /\bstretch\b/i],
];
const tone: Array<[Mood, RegExp]> = [
  ["sad", /\b(?:sorry for your loss|griev\w*|heartbroken|sad|unfortunately)\b/i],
  ["surprised", /\b(?:wow|unexpected|surpris\w*|didn't see that coming)\b/i],
  ["excited", /\b(?:thrilled|can't wait|fantastic|incredible|let's celebrate|we did it)\b/i],
  ["happy", /\b(?:happy|glad|wonderful|congratulations|great news|delighted|well done)\b/i],
  ["concerned", /\b(?:worried|concern\w*|be careful|that sounds hard)\b/i],
  ["annoyed", /\b(?:frustrat\w*|annoy\w*|irritat\w*)\b/i],
];

export function readPerformance(value: unknown, reply: string, prompt: string): PerformanceCue {
  const cue = value as Partial<PerformanceCue> | null | undefined;
  const mood =
    cue && moods.includes(cue.mood as Mood)
      ? cue.mood!
      : (tone.find(([, pattern]) => pattern.test(reply))?.[0] ?? "neutral");
  const instruction =
    !/\b(?:don't|do not|never|stop)\b/i.test(prompt) &&
    /^\s*(?:(?:hey[, ]+)?luna[, ]+)?(?:(?:could|can|would|will) you\s+|(?:i want you to|please)\s+)*(?:jump|hop|leap|sit|cross|perch|walk|stroll|wander|pace|move|stand|wave|nod|shrug|stretch)\b/i.test(
      prompt,
    );
  const requested = instruction
    ? requests.find(([, pattern]) => pattern.test(prompt))?.[0]
    : undefined;
  const offeredMovement = reply.match(/\b(?:I(?:['’]ll| will| can)|let me)\s+([^.!?]{1,65})/i)?.[1];
  const offered = offeredMovement
    ? requests.find(([, pattern]) => pattern.test(offeredMovement))?.[0]
    : undefined;
  const action =
    requested ??
    (cue?.action === offered && offered && !/\b(?:don't|do not|never|stop)\b/i.test(prompt)
      ? offered
      : "none");
  const intensity =
    typeof cue?.intensity === "number" && Number.isFinite(cue.intensity)
      ? Math.min(1, Math.max(0, cue.intensity))
      : mood === "excited"
        ? 0.9
        : 0.55;
  const beats: Beat[] = [];
  if (Array.isArray(cue?.beats)) {
    for (const beat of cue.beats.slice(0, 3)) {
      const phrase = typeof beat?.phrase === "string" ? beat.phrase.trim() : "";
      if (
        phrase.length < 2 ||
        phrase.length > 100 ||
        !reply.includes(phrase) ||
        !speechGestures.includes(beat?.gesture) ||
        beats.some((prior) => prior.phrase === phrase)
      )
        continue;
      const level = Number.isFinite(beat.intensity)
        ? Math.min(1, Math.max(0, beat.intensity))
        : intensity;
      if (level > 0) beats.push({ phrase, gesture: beat.gesture, intensity: level });
    }
  }
  return { mood, action, intensity, beats };
}

const moodGesture: Partial<Record<Mood, SpeechGesture>> = {
  happy: "affirm",
  excited: "celebrate",
  sad: "reassure",
  concerned: "reassure",
  surprised: "startle",
  annoyed: "doubt",
};

export function timeSpeechBeats(
  cue: PerformanceCue,
  reply: string,
  seconds?: number,
): SpeechBeat[] {
  const duration = seconds ?? Math.min(12, Math.max(1.6, reply.split(/\s+/).length / 3));
  const beats = (cue.beats ?? [])
    .map(({ phrase, gesture, intensity, spokenAt }) => ({
      at: Math.max(
        0.12,
        (spokenAt !== undefined && spokenAt <= duration
          ? spokenAt
          : ((Math.max(0, reply.indexOf(phrase)) + phrase.length * 0.2) /
              Math.max(1, reply.length)) *
            duration) - 0.12,
      ),
      gesture,
      intensity,
    }))
    .sort((a, b) => a.at - b.at);
  if (!beats.length && cue.action === "none" && moodGesture[cue.mood]) {
    beats.push({ at: 0.2, gesture: moodGesture[cue.mood]!, intensity: cue.intensity });
  }
  const spaced: SpeechBeat[] = [];
  for (const beat of beats) {
    if (cue.action !== "none" && beat.at < 1.4) continue;
    if (beat.at - (spaced.at(-1)?.at ?? -Infinity) >= 1.1) spaced.push(beat);
  }
  return spaced;
}
