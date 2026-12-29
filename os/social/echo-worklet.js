// Mono G.711 µ-law, 8 kHz. Average each sampling interval before downsampling.
// Each packet contains 120 ms. No recording, disk or network access here.
class EchoCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.reset();
    this.port.onmessage = ({ data }) => {
      this.muted = !!data;
      this.reset();
    };
  }
  reset() {
    this.total = 0;
    this.count = 0;
    this.phase = 0;
    this.n = 1;
    this.out = new Uint8Array(961);
    this.out[0] = 2;
  }
  process(inputs) {
    const source = inputs[0]?.[0];
    if (!source || this.muted) return true;
    for (let i = 0; i < source.length; i++) {
      this.total += source[i];
      this.count++;
      this.phase += 8000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const x = this.total / this.count;
      this.total = 0;
      this.count = 0;
      const magnitude = Math.min(Math.floor(Math.abs(x) * 32768), 32635) + 132;
      const exponent = 24 - Math.clz32(magnitude);
      const mantissa = (magnitude >> (exponent + 3)) & 15;
      this.out[this.n++] = ((x < 0 ? 128 : 0) | (exponent << 4) | mantissa) ^ 255;
      if (this.n === 961) {
        this.port.postMessage(this.out, [this.out.buffer]);
        this.out = new Uint8Array(961);
        this.out[0] = 2;
        this.n = 1;
      }
    }
    return true;
  }
}
registerProcessor('warmth-echo-voice', EchoCapture);
