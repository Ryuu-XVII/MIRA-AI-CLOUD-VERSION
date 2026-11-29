import microphoneModule from "./live-microphone.worklet.js?url&no-inline";

const targetSampleRate = 16_000;
const frameMs = 20;
const maxSpeechMs = 13_200;
const pauseMs = 580;
const preRollFrames = 11;

function toWave(frames: Float32Array[], rate: number) {
  const combined = new Float32Array(frames.reduce((total, frame) => total + frame.length, 0));
  let cursor = 0;
  for (const frame of frames) {
    combined.set(frame, cursor);
    cursor += frame.length;
  }
  const stride = rate / targetSampleRate;
  const length = Math.floor(combined.length / stride);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const tag = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const at = i * stride;
    const lower = Math.floor(at);
    const next = combined[lower + 1] ?? combined[lower];
    const sample = combined[lower] + (next - combined[lower]) * (at - lower);
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

export function createSpeechGate(onUtterance: (frames: Float32Array[]) => void) {
  const preRoll: Float32Array[] = [];
  let frames: Float32Array[] | undefined;
  let noise = 0.003;
  let onset = 0;
  let voiced = 0;
  let quiet = 0;
  let calibrate = 8;

  function reset() {
    preRoll.length = 0;
    frames = undefined;
    onset = voiced = quiet = 0;
  }

  return {
    reset,
    push(frame: Float32Array) {
      let power = 0;
      for (const sample of frame) power += sample * sample;
      const level = Math.sqrt(power / frame.length);
      if (calibrate > 0) {
        calibrate--;
        noise = Math.max(0.001, Math.min(0.022, noise * 0.8 + level * 0.2));
      }
      if (!frames) {
        preRoll.push(frame);
        if (preRoll.length > preRollFrames) preRoll.shift();
        if (level >= Math.max(0.009, noise * 2.8)) onset += frameMs;
        else {
          onset = Math.max(0, onset - frameMs * 2);
          noise = Math.max(0.001, noise * 0.97 + level * 0.03);
        }
        if (onset >= 60) {
          frames = [...preRoll];
          voiced = onset;
        }
        return;
      }
      frames.push(frame);
      if (level >= Math.max(0.006, noise * 1.65)) {
        voiced += frameMs;
        quiet = 0;
      } else {
        quiet += frameMs;
      }
      if (quiet < pauseMs && frames.length * frameMs < maxSpeechMs) return;
      const captured = frames;
      const valid = voiced >= 140;
      reset();
      if (valid) onUtterance(captured);
    },
  };
}

export async function openLiveMicrophone(
  onUtterance: (recording: Blob) => void,
  onDisconnect: () => void,
) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const tracks = stream.getTracks();
  let context: AudioContext | undefined;
  try {
    context = new AudioContext({ sampleRate: targetSampleRate });
    await context.audioWorklet.addModule(microphoneModule);
    await context.resume();
    const rate = context.sampleRate;
    const source = context.createMediaStreamSource(stream);
    const processor = new AudioWorkletNode(context, "luna-microphone", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      outputChannelCount: [1],
    });
    source.connect(processor);
    processor.connect(context.destination);
    let active = false;
    let closed = false;
    const gate = createSpeechGate((frames) => {
      pause();
      onUtterance(toWave(frames, rate));
    });
    processor.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (active) gate.push(data);
    };
    const disconnect = () => {
      if (!closed) onDisconnect();
    };
    tracks.forEach((track) => track.addEventListener("ended", disconnect));
    processor.addEventListener("processorerror", disconnect);

    function pause() {
      active = false;
      gate.reset();
      processor.port.postMessage(false);
    }

    return {
      listen() {
        if (closed) return;
        gate.reset();
        active = true;
        processor.port.postMessage(true);
      },
      close() {
        if (closed) return;
        pause();
        closed = true;
        processor.port.close();
        source.disconnect();
        processor.disconnect();
        tracks.forEach((track) => {
          track.removeEventListener("ended", disconnect);
          track.stop();
        });
        processor.removeEventListener("processorerror", disconnect);
        void context?.close().catch(() => {});
      },
    };
  } catch (error) {
    tracks.forEach((track) => track.stop());
    void context?.close().catch(() => {});
    throw error;
  }
}
