import { invoke, isTauri } from "@tauri-apps/api/core";

const selectedModelKey = "selected";

export async function getDefaultModel() {
  if (!isTauri()) return;
  const bytes = await invoke<ArrayBuffer>("load_default_model");
  if (bytes.byteLength > 0) return new File([bytes], "Luna_Amagi_Free.vrm");
}

async function openModelStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mira-companion", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("models");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getSelectedModel(): Promise<File | undefined> {
  const database = await openModelStore();
  try {
    return await new Promise<File | undefined>((resolve, reject) => {
      const request = database.transaction("models").objectStore("models").get(selectedModelKey);
      request.onsuccess = () =>
        resolve(request.result instanceof File ? request.result : undefined);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function saveSelectedModel(file?: File) {
  const database = await openModelStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("models", "readwrite");
      const store = transaction.objectStore("models");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      if (file) store.put(file, selectedModelKey);
      else store.delete(selectedModelKey);
    });
  } finally {
    database.close();
  }
}
