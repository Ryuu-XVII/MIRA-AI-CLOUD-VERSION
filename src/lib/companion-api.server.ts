import { Buffer } from "node:buffer";
import { env } from "node:process";
import { timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { actions, moods, readPerformance, speechGestures } from "../companion/performance";
import { firebaseProjectId } from "./firebase-config";
import { lunaPersonality } from "./luna-personality";

const companionPath = "/api/luna/companion/";
const previousCompanionPath = "/api/mira/companion/";
const defaultInworldVoice = "Asuka";

export function isCompanionPath(path: string) {
  return path.startsWith(companionPath) || path.startsWith(previousCompanionPath);
}

const firebaseKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const issuer = `https://securetoken.google.com/${firebaseProjectId}`;
const turn = z.object({
  role: z.enum(["user", "model"]),
  text: z.string().trim().min(1).max(1200),
});
type Turn = z.infer<typeof turn>;
type LocalCompanion = {
  token: string;
  loadMemory: () => Promise<Turn[]>;
  saveTurn: (prompt: string, reply: string) => Promise<void>;
};
const chatInput = z.object({
  text: turn.shape.text,
  performance: z.boolean().optional(),
  history: z
    .array(turn)
    .max(8)
    .default([])
    .refine(
      (items) =>
        items.length % 2 === 0 &&
        items.every((item, index) => item.role === (index % 2 ? "model" : "user")),
    ),
});
const speechInput = z.object({
  text: turn.shape.text,
  timing: z.boolean().optional(),
  provider: z.enum(["inworld", "elevenlabs"]).optional(),
  live: z.boolean().optional(),
});
const inworldAudio = z.object({
  audioContent: z.string().min(1),
  timestampInfo: z
    .object({
      characterAlignment: z
        .object({
          characters: z.array(z.string()),
          characterStartTimeSeconds: z.array(z.number()),
          characterEndTimeSeconds: z.array(z.number()),
        })
        .optional(),
    })
    .optional(),
});
const audioTypes = new Set(["audio/webm", "audio/ogg", "audio/wav", "audio/mp4"]);

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export async function handleCompanionRequest(
  request: Request,
  local?: LocalCompanion,
): Promise<Response> {
  const url = new URL(request.url);
  const prefix = url.pathname.startsWith(companionPath) ? companionPath : previousCompanionPath;
  const action = url.pathname.slice(prefix.length);
  const origin = request.headers.get("Origin");
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const respond = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (
    origin &&
    !["https://tauri.localhost", "http://127.0.0.1:5174", "http://localhost:5174"].includes(origin)
  ) {
    return respond(403, "This origin cannot access Luna.");
  }
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    headers.set("Access-Control-Allow-Methods", local ? "GET, POST, OPTIONS" : "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    return new Response(null, { status: 204, headers });
  }
  const memoryRequest = Boolean(local) && action === "memory";
  const providersRequest = Boolean(local) && action === "voice-providers";
  const readRequest = memoryRequest || providersRequest;
  if (request.method !== (readRequest ? "GET" : "POST"))
    return respond(
      405,
      readRequest ? "Use GET for this request." : "Use POST for companion requests.",
    );
  if (!readRequest && !["chat", "speech", "transcribe"].includes(action))
    return respond(404, "Unknown companion request.");

  const match = /^Bearer ([\w.-]{1,8192})$/i.exec(request.headers.get("Authorization") ?? "");
  if (local) {
    const supplied = Buffer.from(match?.[1] ?? "");
    const expected = Buffer.from(local.token);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
      return respond(401, "Open Luna in the local Windows app.");
  } else {
    if (!match) return respond(401, "Sign in to use Luna's voice.");
    const allowed =
      (env.LUNA_COMPANION_ALLOWED_UIDS ?? env.MIRA_COMPANION_ALLOWED_UIDS)
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    if (!allowed.length) return respond(503, "Luna's voice service needs to be configured.");

    try {
      const { payload } = await jwtVerify(match[1], firebaseKeys, {
        issuer,
        audience: firebaseProjectId,
        algorithms: ["RS256"],
        requiredClaims: ["sub", "iat", "exp", "auth_time"],
      });
      const now = Date.now() / 1000;
      if (
        typeof payload.auth_time !== "number" ||
        payload.auth_time > now ||
        !payload.iat ||
        payload.iat > now
      ) {
        return respond(401, "Your Luna session has expired. Sign in again.");
      }
      if (!payload.sub || !allowed.includes(payload.sub))
        return respond(403, "This account cannot use companion voice.");
    } catch {
      return respond(401, "Your Luna session has expired. Sign in again.");
    }
  }

  if (providersRequest) {
    return Response.json(
      {
        inworld: Boolean(env.INWORLD_API_KEY?.trim()),
        elevenlabs: Boolean(env.ELEVENLABS_API_KEY?.trim()),
        inworldVoice: env.LUNA_INWORLD_VOICE_ID?.trim() || defaultInworldVoice,
      },
      { headers },
    );
  }

  if (memoryRequest && local) {
    try {
      return Response.json({ messages: await local.loadMemory() }, { headers });
    } catch {
      return respond(503, "Luna couldn't load her Firestore memory.");
    }
  }

  const mimeType = request.headers.get("Content-Type")?.split(";")[0];
  const isAudio = action === "transcribe";
  if (isAudio ? !mimeType || !audioTypes.has(mimeType) : mimeType !== "application/json") {
    return respond(415, "Unsupported request format.");
  }

  try {
    const body = await readBody(request, isAudio ? 512_000 : 48_000);
    if (!body) return respond(413, "That request is too large.");
    if (!body.length) return respond(400, "Send a message or recording.");
    let data: unknown;
    if (!isAudio) {
      try {
        data = JSON.parse(new TextDecoder().decode(body));
      } catch {
        return respond(400, "That message could not be read.");
      }
    }
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);

    if (action === "speech") {
      const input = speechInput.safeParse(data);
      if (!input.success) return respond(400, "Send a valid reply to speak.");
      const inworldKey = env.INWORLD_API_KEY?.trim();
      const provider = input.data.provider ?? (local && inworldKey ? "inworld" : "elevenlabs");
      if (provider === "inworld") {
        if (!inworldKey)
          return respond(
            503,
            "Add INWORLD_API_KEY to .env and restart the local backend to use Inworld.",
          );
        const request = await fetch("https://api.inworld.ai/tts/v1/voice", {
          method: "POST",
          headers: { Authorization: `Basic ${inworldKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            text: input.data.text,
            voiceId: env.LUNA_INWORLD_VOICE_ID?.trim() || defaultInworldVoice,
            modelId: input.data.live ? "inworld-tts-2-flash" : "inworld-tts-2",
            audioConfig: { audioEncoding: "MP3" },
            ...(input.data.timing && { timestampType: "CHARACTER" }),
          }),
          signal,
        });
        if (!request.ok) {
          await request.body?.cancel();
          return respond(502, "Inworld couldn't produce Luna's audio.");
        }
        const result = inworldAudio.safeParse(await request.json());
        if (!result.success) return respond(502, "Inworld returned an invalid speech response.");
        if (!input.data.timing) {
          headers.set("Content-Type", "audio/mpeg");
          return new Response(Uint8Array.from(Buffer.from(result.data.audioContent, "base64")), {
            headers,
          });
        }
        const alignment = result.data.timestampInfo?.characterAlignment;
        return Response.json(
          {
            audio_base64: result.data.audioContent,
            alignment: alignment
              ? {
                  characters: alignment.characters,
                  character_start_times_seconds: alignment.characterStartTimeSeconds,
                  character_end_times_seconds: alignment.characterEndTimeSeconds,
                }
              : null,
          },
          { headers },
        );
      }
      const key = env.ELEVENLABS_API_KEY;
      const voice =
        env.LUNA_ELEVENLABS_VOICE_ID || env.MIRA_ELEVENLABS_VOICE_ID || "cgSgspJ2msm6clMCkdW9";
      if (!key) return respond(503, "Luna's speech service needs to be configured.");
      const format = input.data.timing ? "application/json" : "audio/mpeg";
      const speech = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}${input.data.timing ? "/with-timestamps" : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "xi-api-key": key, Accept: format },
          body: JSON.stringify({ text: input.data.text, model_id: "eleven_multilingual_v2" }),
          signal,
        },
      );
      if (!speech.ok || !speech.body) {
        await speech.body?.cancel();
        return respond(502, "Luna's speech service couldn't produce audio.");
      }
      headers.set("Content-Type", format);
      return new Response(speech.body, { headers });
    }

    const transcriptionKey = local && isAudio ? env.INWORLD_API_KEY?.trim() : undefined;
    if (transcriptionKey) {
      try {
        const transcription = await fetch("https://api.inworld.ai/stt/v1/transcribe", {
          method: "POST",
          headers: {
            Authorization: `Basic ${transcriptionKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            transcribeConfig: { modelId: "inworld/inworld-stt-1", audioEncoding: "AUTO_DETECT" },
            audioData: { content: Buffer.from(body).toString("base64") },
          }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
        });
        if (transcription.ok) {
          const result = (await transcription.json()) as {
            transcription?: { transcript?: unknown };
          };
          if (typeof result.transcription?.transcript === "string") {
            return Response.json(
              { text: result.transcription.transcript.trim().slice(0, 1200) },
              { headers },
            );
          }
        } else {
          await transcription.body?.cancel();
        }
      } catch {
        signal.throwIfAborted();
      }
    }

    const key = env.GEMINI_API_KEY;
    if (!key) return respond(503, "Luna's Gemini service needs to be configured.");
    const input = chatInput.safeParse(data);
    if (!isAudio && !input.success) return respond(400, "Send a valid message to Luna.");
    let history = input.success ? input.data.history : [];
    if (local && !isAudio && input.success) {
      // A transient Firestore failure should leave the current conversation usable.
      try {
        history = (await local.loadMemory()).slice(-8);
      } catch {
        // Use the current session as context until Firestore is reachable.
      }
    }
    const performance = !isAudio && input.success && input.data.performance;
    const contents = isAudio
      ? [
          {
            role: "user",
            parts: [
              {
                text: "Transcribe the speech verbatim. Output only the transcript. If there is no intelligible speech, return [silence].",
              },
              {
                inlineData: {
                  mimeType: mimeType === "audio/mp4" ? "audio/m4a" : mimeType,
                  data: Buffer.from(body).toString("base64"),
                },
              },
            ],
          },
        ]
      : input.success
        ? [...history, { role: "user", text: input.data.text }].map(({ role, text }) => ({
            role,
            parts: [{ text }],
          }))
        : [];
    const model = env.LUNA_GEMINI_MODEL || env.MIRA_GEMINI_MODEL || "gemini-3.5-flash-lite";
    const gemini = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents,
          ...(!isAudio && {
            systemInstruction: {
              parts: [
                {
                  text:
                    lunaPersonality +
                    (performance
                      ? " Return the spoken text, Luna's dominant mood and its intensity, one whole-body action, and zero to three meaningful speech beats. Use action none unless the user requests a movement or Luna explicitly offers to perform one. Use perch for app or taskbar seating and cross for crossing legs. Each beat must quote a short, exact, unique phrase from the spoken text and choose a matching gesture: affirm an agreement, explain an important point, reassure an upset person, celebrate good news, startle at a surprise, doubt a questionable claim, or greet a person. Match the strength of each gesture to its meaning. Leave beats empty for plain factual or quiet lines. Never include acting directions in the spoken text."
                      : ""),
                },
              ],
            },
          }),
          generationConfig: {
            maxOutputTokens: performance ? 720 : 400,
            temperature: 0.2,
            ...(performance && {
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  text: { type: "STRING" },
                  mood: { type: "STRING", enum: moods },
                  action: { type: "STRING", enum: actions },
                  intensity: { type: "NUMBER", minimum: 0, maximum: 1 },
                  beats: {
                    type: "ARRAY",
                    maxItems: 3,
                    items: {
                      type: "OBJECT",
                      properties: {
                        phrase: { type: "STRING" },
                        gesture: { type: "STRING", enum: speechGestures },
                        intensity: { type: "NUMBER", minimum: 0, maximum: 1 },
                      },
                      required: ["phrase", "gesture", "intensity"],
                    },
                  },
                },
                required: ["text", "mood", "action", "intensity", "beats"],
              },
            }),
          },
        }),
        signal,
      },
    );
    if (!gemini.ok) {
      await gemini.body?.cancel();
      return respond(502, "Luna's Gemini service couldn't complete the request.");
    }
    const result = (await gemini.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text =
      result.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("")
        .trim() ?? "";
    if (!text && !isAudio) return respond(502, "Luna didn't receive a reply.");
    const saveMemory = async (reply: string) => {
      if (!local || !input.success || isAudio) return {};
      try {
        await local.saveTurn(input.data.text, reply);
        return { memorySaved: true };
      } catch {
        return { memorySaved: false };
      }
    };
    if (performance && input.success) {
      const cue = z.object({ text: turn.shape.text }).passthrough().safeParse(JSON.parse(text));
      if (!cue.success) return respond(502, "Luna didn't receive a usable reply.");
      return Response.json(
        {
          text: cue.data.text,
          ...readPerformance(cue.data, cue.data.text, input.data.text),
          ...(await saveMemory(cue.data.text)),
        },
        { headers },
      );
    }
    return Response.json(
      {
        text: isAudio && text === "[silence]" ? "" : text.slice(0, 1200),
        ...(await saveMemory(text.slice(0, 1200))),
      },
      { headers },
    );
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return respond(
      timeout ? 504 : 502,
      timeout ? "Luna's request timed out." : "Luna's service is temporarily unavailable.",
    );
  }
}
