// Mono, 16 kHz, signed 16-bit samples. Send 40 ms frames.
class VayraPCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pcm = new Int16Array(640);
    this.i = 0;
    this.sum = 0;
    this.count = 0;
    this.phase = 0;
  }
  process(inputs) {
    const data = inputs[0]?.[0];
    if (data)
      for (const sample of data) {
        this.sum += sample;
        this.count++;
        this.phase += 16000;
        if (this.phase >= sampleRate) {
          this.pcm[this.i++] = Math.max(
            -32768,
            Math.min(32767, Math.round((this.sum / this.count) * 32768)),
          );
          this.phase -= sampleRate;
          this.sum = 0;
          this.count = 0;
          if (this.i === 640) {
            this.port.postMessage(this.pcm.buffer, [this.pcm.buffer]);
            this.pcm = new Int16Array(640);
            this.i = 0;
          }
        }
      }
    return true;
  }
}
registerProcessor("vayra-pcm", VayraPCM);
