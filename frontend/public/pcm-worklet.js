/* Causal windowed-sinc resampler. 32-tap FIR, 16-input-sample group delay. */
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ring = new Float32Array(128);
    this.index = 0;
    this.next = 0;
    this.ratio = sampleRate / 16000;
    this.cutoff = Math.min(1, 16000 / sampleRate) * 0.9;
    this.frame = new Int16Array(512);
    this.offset = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels || !channels.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let sample = 0;
      for (const channel of channels) sample += channel[i] / channels.length;
      this.ring[this.index % 128] = sample;
      if (this.index >= this.next) {
        const center = this.next - 16;
        let value = 0,
          weight = 0;
        for (
          let k = Math.ceil(center - 15);
          k <= Math.floor(center + 15);
          k++
        ) {
          const distance = center - k;
          const x = Math.PI * distance * this.cutoff;
          const sinc = Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x;
          const window = 0.5 + 0.5 * Math.cos((Math.PI * distance) / 16);
          const coefficient = this.cutoff * sinc * window;
          value += (k >= 0 ? this.ring[k % 128] : 0) * coefficient;
          weight += coefficient;
        }
        value /= weight;
        this.frame[this.offset++] = Math.round(
          Math.max(-1, Math.min(1, value)) * 32767,
        );
        if (this.offset === 512) {
          this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
          this.frame = new Int16Array(512);
          this.offset = 0;
        }
        this.next += this.ratio;
      }
      this.index++;
    }
    return true;
  }
}
registerProcessor("fennvox-pcm", PCMProcessor);
