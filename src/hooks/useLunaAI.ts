import { useState, useRef, useEffect } from "react";
import { GoogleGenerativeAI, ChatSession } from "@google/generative-ai";
import { fetchApiKeys, db } from "@/lib/firebase";
import { lunaPersonality } from "@/lib/luna-personality";
import { useAuth } from "./useAuth";
import { doc, getDoc, setDoc, collection, addDoc, serverTimestamp } from "firebase/firestore";

export type Msg = {
  id: number;
  from: "master" | "sage";
  text: string;
  analysis?: string[];
};

export function useLunaAI(
  onMessageUpdate?: (messages: Msg[]) => void,
  onHistoryLoaded?: (messages: Msg[]) => void
) {
  const { user } = useAuth();
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAwake, setIsAwake] = useState(false);
  const [quota, setQuota] = useState<{ count: number; limit: number } | null>(null);
  
  const chatSessionRef = useRef<ChatSession | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onMessageUpdateRef = useRef(onMessageUpdate);
  const onHistoryLoadedRef = useRef(onHistoryLoaded);
  const isSpeakingRef = useRef(false);
  const isAwakeRef = useRef(false);
  const awakeTimerRef = useRef<any>(null);

  useEffect(() => {
    onMessageUpdateRef.current = onMessageUpdate;
    onHistoryLoadedRef.current = onHistoryLoaded;
  }, [onMessageUpdate, onHistoryLoaded]);

  // Robust Speech Recognition engine with error recovery & fallback
  useEffect(() => {
    let mediaStream: MediaStream | null = null;
    let speechRec: any = null;
    let isMounted = true;

    async function initAlwaysOnMic() {
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isMounted) return;

        setIsListening(true);

        const SpeechRecognition =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

        if (SpeechRecognition) {
          speechRec = new SpeechRecognition();
          speechRec.continuous = true;
          speechRec.interimResults = true;
          speechRec.lang = "en-US";

          speechRec.onend = () => {
            // Auto-restart speech engine if ended naturally
            if (isMounted && !isSpeakingRef.current) {
              setTimeout(() => {
                if (isMounted && !isSpeakingRef.current) {
                  try {
                    speechRec.start();
                  } catch (e) {}
                }
              }, 200);
            }
          };

          speechRec.onerror = (e: any) => {
            if (e.error !== "no-speech" && e.error !== "aborted") {
              console.warn("Speech recognition notice:", e.error);
            }
          };

          speechRec.onresult = (e: any) => {
            for (let i = e.resultIndex; i < e.results.length; ++i) {
              const transcript = e.results[i][0].transcript.trim();
              const wakeword = /\b(?:(?:hey|hi|hello|okay|ok)\s+)?(?:luna|loona)\b[,\s]*/i.exec(transcript);
              const afterWakeword = wakeword ? transcript.slice(wakeword.index + wakeword[0].length).trim() : transcript;

              // 1. User is in active wake window
              if (isAwakeRef.current && !isSpeakingRef.current && (e.results[i].isFinal || transcript.length > 8)) {
                const cleanFollowUp = afterWakeword || transcript;

                console.log("Processing command in active wake window:", cleanFollowUp);
                isAwakeRef.current = false;
                setIsAwake(false);
                if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
                handleMasterInput(cleanFollowUp);
                break;
              }

              // 2. Wake word spoken
              if (wakeword && !isSpeakingRef.current) {
                const cleanPrompt = afterWakeword;

                if (!cleanPrompt) {
                  // User ONLY said her name
                  if (e.results[i].isFinal || transcript.length <= 6) {
                    console.log("Wake word spoken alone. Acknowledging out loud...");
                    isAwakeRef.current = true;
                    setIsAwake(true);
                    
                    const ackText = "Hey, I?m listening. What?s up?";
                    if (onMessageUpdateRef.current) {
                      onMessageUpdateRef.current([
                        {
                          id: Date.now(),
                          from: "sage",
                          text: ackText,
                          analysis: ["Wake word 'Luna' verified", "Active command window open"],
                        },
                      ]);
                    }
                    saveMessageToFirestore("sage", ackText);
                    playVoice(ackText);
                  }
                } else if (e.results[i].isFinal) {
                  // User said her name AND command together
                  console.log("Wake word and command spoken together:", cleanPrompt);
                  handleMasterInput(cleanPrompt);
                }
                break;
              }
            }
          };

          try {
            speechRec.start();
          } catch (e) {}
        }
      } catch (err) {
        console.error("Failed to access microphone stream:", err);
      }
    }

    initAlwaysOnMic();
    audioRef.current = new Audio();

    return () => {
      isMounted = false;
      if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
      if (speechRec) {
        try {
          speechRec.stop();
        } catch (e) {}
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function getKeys() {
    const keys = await fetchApiKeys();

    if (!keys || !keys.gemini || !keys.elevenLabs) {
      throw new Error("Missing API keys from Firebase.");
    }
    return {
      geminiKey: keys.gemini,
      elevenLabsKey: keys.elevenLabs,
      voiceId: keys.voiceId || "cgSgspJ2msm6clMCkdW9",
    };
  }

  // Safe Firestore message saver with fallback error handling
  async function saveMessageToFirestore(from: "master" | "sage", text: string) {
    const targetUid = user?.uid || "guest_master";
    try {
      await addDoc(collection(db, "users", targetUid, "messages"), {
        from,
        text,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn("Firestore message save fallback:", err);
    }
  }

  async function initChat() {
    try {
      const { geminiKey } = await getKeys();
      const genAI = new GoogleGenerativeAI(geminiKey);
      const model = genAI.getGenerativeModel({
        model: "gemini-3.5-flash-lite",
        systemInstruction: lunaPersonality,
        generationConfig: {
          maxOutputTokens: 150,
          temperature: 0.2,
        },
      });

      const primer = [
        { role: "user", parts: [{ text: "You are Luna, my AI companion." }] },
        { role: "model", parts: [{ text: "Luna here. What are we getting into today?" }] },
      ];
      let history = primer;

      const targetUid = user?.uid || "guest_master";
      try {
        const userDoc = await getDoc(doc(db, "users", targetUid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          if (data.chatHistory) {
            try {
              const parsed = JSON.parse(data.chatHistory);
              if (Array.isArray(parsed)) {
                const hasPrimer = parsed[0]?.role === "user" && /^you are (?:mira|luna)\b/i.test(parsed[0]?.parts?.[0]?.text ?? "") && parsed[1]?.role === "model";
                history = [...primer, ...(hasPrimer ? parsed.slice(2) : parsed)];
                if (onHistoryLoadedRef.current) {
                  const uiMsgs: Msg[] = history.slice(2).map((item: any, i: number) => ({
                    id: Date.now() + i,
                    from: item.role === "user" ? "master" : "sage",
                    text: item.parts?.[0]?.text || "",
                  }));
                  onHistoryLoadedRef.current(uiMsgs);
                }
              }
            } catch (err) {}
          }
        }
      } catch (err) {
        console.warn("Firestore history init fallback:", err);
      }

      if (history.length > 12) {
        history = [...history.slice(0, 2), ...history.slice(history.length - 10)];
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
        headers: { "xi-api-key": elevenLabsKey },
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
    initChat();
    refreshQuota();
  }, [user]);

  async function handleMasterInput(text: string) {
    if (!text.trim()) return;

    if (onMessageUpdateRef.current) {
      onMessageUpdateRef.current([{ id: Date.now(), from: "master", text: text }]);
    }

    saveMessageToFirestore("master", text);
    setIsProcessing(true);

    try {
      if (!chatSessionRef.current) {
        await initChat();
      }

      const result = await chatSessionRef.current!.sendMessage(text);
      const responseText = result.response.text();

      if (onMessageUpdateRef.current) {
        onMessageUpdateRef.current([
          {
            id: Date.now() + 1,
            from: "sage",
            text: responseText,
            analysis: ["Wake word verified", "Intent parsed", "Response synthesised & stored in memory"],
          },
        ]);
      }

      saveMessageToFirestore("sage", responseText);

      const targetUid = user?.uid || "guest_master";
      try {
        const updatedHistory = await chatSessionRef.current!.getHistory();
        await setDoc(
          doc(db, "users", targetUid),
          {
            chatHistory: JSON.stringify(updatedHistory),
            lastInteraction: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn("Firestore chatHistory update fallback:", err);
      }

      await playVoice(responseText);
    } catch (e: any) {
      console.error(e);
      if (onMessageUpdateRef.current) {
        onMessageUpdateRef.current([{ id: Date.now() + 2, from: "sage", text: `《 Error: ${e.message} 》` }]);
      }
    }

    setIsProcessing(false);
  }

  async function playVoice(text: string) {
    try {
      isSpeakingRef.current = true;
      const { elevenLabsKey, voiceId } = await getKeys();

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

      if (response.ok) {
        refreshQuota();
        const audioBlob = await response.blob();
        const audioUrl = URL.createObjectURL(audioBlob);

        if (audioRef.current) {
          audioRef.current.src = audioUrl;
          audioRef.current.onended = () => {
            isSpeakingRef.current = false;
            isAwakeRef.current = true;
            setIsAwake(true);
            if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
            awakeTimerRef.current = setTimeout(() => {
              isAwakeRef.current = false;
              setIsAwake(false);
            }, 4000);
          };
          audioRef.current.play();
        } else {
          isSpeakingRef.current = false;
        }
      } else {
        isSpeakingRef.current = false;
      }
    } catch (err) {
      console.error("Play voice error:", err);
      isSpeakingRef.current = false;
    }
  }

  function toggleListen() {
    setIsListening((prev) => !prev);
  }

  return {
    isListening,
    isProcessing,
    isAwake,
    quota,
    toggleListen,
    handleMasterInput,
  };
}
