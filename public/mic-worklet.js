class Mic extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(1024)
    this.n = 0
    this.at = 0
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      if (this.n === 0) this.at = (currentFrame + i) / sampleRate
      this.buf[this.n++] = ch[i]
      if (this.n === this.buf.length) {
        const out = this.buf.slice()
        this.port.postMessage({ t: this.at, b: out }, [out.buffer])
        this.n = 0
      }
    }
    return true
  }
}
registerProcessor('mic', Mic)
