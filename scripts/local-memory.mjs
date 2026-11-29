import { randomUUID } from "node:crypto";

const primer = [
  { role: "user", parts: [{ text: "You are Luna, Lord of Wisdom." }] },
  { role: "model", parts: [{ text: "Luna is ready." }] },
];

function decodeHistory(value) {
  let entries;
  try {
    entries = JSON.parse(value || "[]");
  } catch {
    throw new Error("The saved Firestore chatHistory contains invalid JSON.");
  }
  if (!Array.isArray(entries)) throw new Error("Unexpected Firestore chatHistory format.");
  const hasPrimer =
    entries[0]?.role === "user" &&
    /^you are (?:luna|mira)\b/i.test(entries[0]?.parts?.[0]?.text ?? "") &&
    entries[1]?.role === "model";
  return {
    initial: hasPrimer ? entries.slice(0, 2) : primer,
    entries: hasPrimer ? entries.slice(2) : entries,
  };
}

export function createLocalMemory(project, uid, accessToken) {
  const root = `projects/${project}/databases/(default)/documents`;
  const firestore = "https://firestore.googleapis.com/v1/";
  const accountPath = `${root}/users/${encodeURIComponent(uid)}`;
  const accountName = `${root}/users/${uid}`;
  let recentRead;

  async function read() {
    const startedAt = Date.now();
    const response = await fetch(firestore + accountPath, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok && response.status !== 404)
      throw new Error("Firestore memory read returned HTTP " + response.status);
    const result = response.ok ? await response.json() : null;
    if (result === null) await response.body?.cancel();
    const snapshot = {
      ...decodeHistory(result?.fields?.chatHistory?.stringValue),
      updateTime: result?.updateTime,
    };
    if (!recentRead || startedAt >= recentRead.startedAt) recentRead = { startedAt, snapshot };
    return snapshot;
  }

  function messageWrite(id, from, text) {
    return {
      update: {
        name: `${accountName}/messages/${id}`,
        fields: { from: { stringValue: from }, text: { stringValue: text } },
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
    };
  }

  return {
    async loadMemory() {
      const { entries } = await read();
      const turns = [];
      let prompt;
      for (const entry of entries) {
        const text =
          typeof entry?.parts?.[0]?.text === "string"
            ? entry.parts[0].text.trim().slice(0, 1200)
            : "";
        if (text && entry.role === "user") prompt = text;
        if (text && entry.role === "model" && prompt) {
          turns.push({ role: "user", text: prompt }, { role: "model", text });
          prompt = undefined;
        }
      }
      return turns.slice(-60);
    },
    async saveTurn(prompt, reply) {
      const sent = messageWrite(randomUUID(), "master", prompt);
      const received = messageWrite(randomUUID(), "sage", reply);
      const additions = [
        { role: "user", parts: [{ text: prompt }] },
        { role: "model", parts: [{ text: reply }] },
      ];
      for (let attempt = 0; attempt < 3; attempt++) {
        // Reuse the read from the chat request. The commit precondition detects other writers.
        const prior =
          attempt === 0 && recentRead && Date.now() - recentRead.startedAt < 10_000
            ? recentRead.snapshot
            : await read();
        const updatedHistory = JSON.stringify([...prior.initial, ...prior.entries, ...additions]);
        if (Buffer.byteLength(updatedHistory) > 900_000)
          throw new Error("The saved Firestore history has reached its size limit.");
        const update = {
          update: {
            name: accountName,
            fields: { chatHistory: { stringValue: updatedHistory } },
          },
          updateMask: { fieldPaths: ["chatHistory"] },
          currentDocument: prior.updateTime ? { updateTime: prior.updateTime } : { exists: false },
          updateTransforms: [{ fieldPath: "lastInteraction", setToServerValue: "REQUEST_TIME" }],
        };
        const response = await fetch(firestore + root + ":commit", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${await accessToken()}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ writes: [update, sent, received] }),
          signal: AbortSignal.timeout(7000),
        });
        if (response.ok) {
          if (recentRead?.snapshot === prior) recentRead = undefined;
          await response.body?.cancel();
          return;
        }
        const detail = await response.json().catch(() => ({}));
        if (!["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"].includes(detail.error?.status)) {
          throw new Error("Firestore memory write returned HTTP " + response.status);
        }
      }
      throw new Error("Firestore memory changed during the write.");
    },
  };
}
