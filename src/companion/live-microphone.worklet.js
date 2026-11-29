class LunaMicrophone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(Math.round(sampleRate / 50));
    this.length = 0;
    this.active = false;
    this.port.onmessage = ({ data }) => {
      this.active = data === true;
      this.length = 0;
    };
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!this.active || !channel) return true;
    for (const sample of channel) {
      this.frame[this.length++] = sample;
      if (this.length === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(Math.round(sampleRate / 50));
        this.length = 0;
      }
    }
    return true;
  }
}

registerProcessor("luna-microphone", LunaMicrophone);
