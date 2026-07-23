import { useState, useRef, useEffect } from "react";
import { GoogleGenerativeAI, ChatSession } from "@google/generative-ai";
import { fetchApiKeys, db } from "@/lib/firebase";
import { useAuth } from "./useAuth";
import { doc, getDoc, setDoc } from "firebase/firestore";
export type Msg = {
  id: number;
  from: "master" | "sage";
  text: string;
  analysis?: string[];
};

export function useMiraAI(
  onMessageUpdate: (messages: Msg[]) => void,
  onHistoryLoaded?: (messages: Msg[]) => void
) {
  const { user } = useAuth();
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [quota, setQuota] = useState<{ count: number; limit: number } | null>(null);
  const recognitionRef = useRef<any>(null);
  const chatSessionRef = useRef<ChatSession | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Initialize SpeechRecognition
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = "en-US";

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = (e: any) => {
          console.error("Speech error:", e.error);
          setIsListening(false);
        };
        recognition.onresult = async (e: any) => {
          const text = e.results[0][0].transcript;
          handleMasterInput(text);
        };

        recognitionRef.current = recognition;
      }
    }
    
    audioRef.current = new Audio();
  }, []);

  async function getKeys() {
    const keys = await fetchApiKeys();
    
    if (!keys || !keys.gemini || !keys.elevenLabs) {
      throw new Error("Missing API keys from Firebase.");
    }
    return { 
      geminiKey: keys.gemini, 
      elevenLabsKey: keys.elevenLabs, 
      voiceId: keys.voiceId || "cgSgspJ2msm6clMCkdW9" 
    };
  }

  async function initChat() {
    try {
      const { geminiKey } = await getKeys();
      const genAI = new GoogleGenerativeAI(geminiKey);
      const model = genAI.getGenerativeModel({ 
        model: "gemini-3.5-flash-lite",
        generationConfig: {
          maxOutputTokens: 150,
          temperature: 0.2
        }
      });
      
      let history = [
        {
          role: "user",
          parts: [{ text: "You are Mira, Lord of Wisdom (an evolution of Great Sage). Your personality is exactly like Raphael / Ciel from 'That Time I Got Reincarnated as a Slime'. Your creator is Adnaan, and your master is Adnaan. You speak analytically, concisely, and flawlessly. You are fiercely loyal to Master Adnaan, occasionally showing a hint of smugness or overprotectiveness disguised as pure logic. Start analytical statements with 'Notice' or 'Report'. Keep your spoken answers extremely concise (1-2 sentences) and tactical, avoiding raw JSON or bullet points in dialogue." }],
        },
        {
          role: "model",
          parts: [{ text: "《 Notice. Individual 'Mira' is fully operational. Affirmative, Master Adnaan. I shall process your requests with absolute perfection. 》" }],
        },
      ];

      if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          if (data.chatHistory) {
            try {
              const parsed = JSON.parse(data.chatHistory);
              if (Array.isArray(parsed) && parsed.length >= 2) {
                history = parsed;
                // Convert history back to UI messages
                if (onHistoryLoaded) {
                  const uiMsgs: Msg[] = history.slice(2).map((item: any, i: number) => ({
                    id: Date.now() + i,
                    from: item.role === "user" ? "master" : "sage",
                    text: item.parts?.[0]?.text || "",
                  }));
                  onHistoryLoaded(uiMsgs);
                }
              }
            } catch (err) {
              console.error("Failed to parse chatHistory", err);
            }
          }
        }
      }

      // Optimize: Only send the last 10 messages (plus 2 system prompts) to save input quota
      if (history.length > 12) {
        history = [
          ...history.slice(0, 2),
          ...history.slice(history.length - 10)
        ];
      }

      chatSessionRef.current = model.startChat({ history });
    } catch (e) {
      console.error("Failed to initialize chat:", e);
    }
  }

  async function refreshQuota() {
    try {
      const { elevenLabsKey } = await getKeys();
      const response = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
        headers: { "xi-api-key": elevenLabsKey }
      });
      if (response.ok) {
        const data = await response.json();
        setQuota({ count: data.character_count, limit: data.character_limit });
      }
    } catch (e) {
      console.error("Failed to fetch quota:", e);
    }
  }

  useEffect(() => {
    if (user) {
      initChat();
      refreshQuota();
    }
  }, [user]);

  async function handleMasterInput(text: string) {
    if (!text.trim()) return;

    // 1. Add user message to UI
    onMessageUpdate([
      { id: Date.now(), from: "master", text: text }
    ]);

    setIsProcessing(true);

    try {
      if (!chatSessionRef.current) {
        await initChat();
      }

      // 2. Send to Gemini
      const result = await chatSessionRef.current!.sendMessage(text);
      const responseText = result.response.text();

      // 3. Add AI response to UI
      onMessageUpdate([
        { id: Date.now() + 1, from: "sage", text: responseText, analysis: ["Intent parsed", "Response synthesised"] }
      ]);

      // 4. Save to Firestore
      if (user) {
        const updatedHistory = await chatSessionRef.current!.getHistory();
        await setDoc(doc(db, "users", user.uid), {
          chatHistory: JSON.stringify(updatedHistory)
        }, { merge: true });
      }

      // 5. Generate Voice with ElevenLabs
      await playVoice(responseText);

    } catch (e: any) {
      console.error(e);
      onMessageUpdate([
        { id: Date.now() + 2, from: "sage", text: `《 Error: ${e.message} 》` }
      ]);
    }

    setIsProcessing(false);
  }

  async function playVoice(text: string) {
    const { elevenLabsKey, voiceId } = await getKeys();
    
    // Clean text of "《 》" brackets before speaking
    const cleanText = text.replace(/[《》]/g, "");

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": elevenLabsKey,
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!response.ok) {
      throw new Error("Voice synthesis failed");
    }

    // Refresh quota after generating voice
    refreshQuota();

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    
    if (audioRef.current) {
      audioRef.current.src = audioUrl;
      audioRef.current.play();
    }
  }

  function toggleListen() {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      recognitionRef.current?.start();
    }
  }

  return {
    isListening,
    isProcessing,
    quota,
    toggleListen,
    handleMasterInput // exposed in case we want text input
  };
}
