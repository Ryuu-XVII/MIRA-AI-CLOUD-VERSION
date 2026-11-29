import { getFirestore, doc, getDoc } from "firebase/firestore";
import { app, auth } from "./firebase-app";

const db = getFirestore(app);

export { app, auth, db };

export async function fetchApiKeys(): Promise<{ gemini: string; elevenLabs: string; voiceId: string } | null> {
  try {
    const docRef = doc(db, "secrets", "api_keys");
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        gemini: data.GEMINI_API_KEY || "",
        elevenLabs: data.ELEVENLABS_API_KEY || "",
        voiceId: data.VOICE_ID || ""
      };
    } else {
      console.error("No such document in Firestore (/secrets/api_keys)");
      return null;
    }
  } catch (error) {
    console.error("Error fetching keys from Firestore:", error);
    return null;
  }
}
