import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createServer as createViteServer } from "vite";
import { createLocalMemory } from "./local-memory.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = 5175;
const origin = `http://127.0.0.1:${port}`;
const require = createRequire(import.meta.url);

async function firebaseAccess(project) {
  const cliRoot =
    process.env.LUNA_FIREBASE_TOOLS_DIR ??
    process.env.MIRA_FIREBASE_TOOLS_DIR ??
    path.join(process.env.APPDATA ?? "", "npm", "node_modules", "firebase-tools");
  const cli = require(path.join(cliRoot, "lib", "auth.js"));
  const scopes = require(path.join(cliRoot, "lib", "scopes.js"));
  const account = cli.getProjectDefaultAccount(path.resolve(root));
  if (!account?.tokens.refresh_token) throw new Error("Your Firebase CLI session is unavailable.");
  let cached;
  let pending;
  async function accessToken() {
    if (cached?.expires_at > Date.now() + 60_000) return cached.access_token;
    pending ??= cli
      .getAccessToken(account.tokens.refresh_token, [
        scopes.OPENID,
        scopes.EMAIL,
        scopes.CLOUD_PLATFORM,
        scopes.FIREBASE_PLATFORM,
      ])
      .then((value) => {
        if (!value?.access_token) throw new Error("Couldn’t refresh the Firebase CLI session.");
        cached = value;
        return value.access_token;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  }
  const headers = { Authorization: `Bearer ${await accessToken()}` };
  const result = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ email: [account.user.email] }),
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!result.ok) throw new Error("Firebase Auth account lookup returned HTTP " + result.status);
  const { users = [] } = await result.json();
  const enabled = users.filter((user) => !user.disabled && user.localId);
  if (enabled.length !== 1)
    throw new Error("The Firebase CLI account did not resolve to one Luna memory profile.");
  if (!process.env.LUNA_ELEVENLABS_VOICE_ID && !process.env.MIRA_ELEVENLABS_VOICE_ID) {
    const voice = await fetch(
      `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/secrets/api_keys?mask.fieldPaths=VOICE_ID`,
      {
        headers,
        signal: AbortSignal.timeout(8000),
      },
    ).catch(() => null);
    if (voice?.ok) {
      const stored = (await voice.json()).fields?.VOICE_ID?.stringValue?.trim();
      if (stored) process.env.LUNA_ELEVENLABS_VOICE_ID = stored;
    } else {
      await voice?.body?.cancel();
    }
  }
  return createLocalMemory(project, enabled[0].localId, accessToken);
}

async function main() {
  process.loadEnvFile(path.join(root, ".env"));
  if (!process.env.GEMINI_API_KEY?.trim() || !process.env.ELEVENLABS_API_KEY?.trim()) {
    throw new Error("Add GEMINI_API_KEY and ELEVENLABS_API_KEY to .env.");
  }
  if (!process.env.LOCALAPPDATA) throw new Error("The local companion server requires Windows.");
  const project = JSON.parse(await readFile(path.join(root, ".firebaserc"), "utf8")).projects
    .default;
  const local = { ...(await firebaseAccess(project)), token: randomBytes(32).toString("hex") };
  await local.loadMemory();
  const vite = await createViteServer({
    root,
    configFile: false,
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
  });
  const { handleCompanionRequest, isCompanionPath } = await vite.ssrLoadModule(
    "/src/lib/companion-api.server.ts",
  );
  const server = createHttpServer(async (incoming, outgoing) => {
    if (
      incoming.headers.host !== `127.0.0.1:${port}` ||
      !incoming.url ||
      !isCompanionPath(incoming.url)
    ) {
      outgoing.writeHead(404).end();
      return;
    }
    const abort = new AbortController();
    outgoing.on("close", () => {
      if (!outgoing.writableFinished) abort.abort();
    });
    try {
      const method = incoming.method ?? "GET";
      const request = new Request(origin + incoming.url, {
        method,
        headers: incoming.headers,
        signal: abort.signal,
        ...(method === "POST" && { body: Readable.toWeb(incoming), duplex: "half" }),
      });
      const response = await handleCompanionRequest(request, local);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
      else outgoing.end();
    } catch {
      if (!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end();
    }
  });
  server.requestTimeout = 30_000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const directory = path.join(process.env.LOCALAPPDATA, "com.adnaan.mira");
  await mkdir(directory, { recursive: true });
  const temporaryToken = path.join(directory, `local-api-token.${process.pid}`);
  await writeFile(temporaryToken, local.token, { mode: 0o600 });
  await rename(temporaryToken, path.join(directory, "local-api-token"));
  console.log(`Luna local API ready at ${origin}. Existing Firestore memory is connected.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "The local Luna service could not start.");
  process.exit(1);
});
