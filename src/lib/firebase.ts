import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDoc } from "firebase/firestore";

const firebaseConfig = {
  projectId: "gen-lang-client-0895523105",
  appId: "1:618906886838:web:918dcad600da799b443c17",
  storageBucket: "gen-lang-client-0895523105.firebasestorage.app",
  apiKey: "AIzaSyCfYP6ikKjhQjWk-DEjvKu-FX2UrFZsqp4",
  authDomain: "gen-lang-client-0895523105.firebaseapp.com",
  messagingSenderId: "618906886838",
  measurementId: "G-EW0S94ZG57"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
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
