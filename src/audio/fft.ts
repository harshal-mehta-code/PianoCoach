/** In-place radix-2 FFT with precomputed tables. */
export class FFT {
  readonly n: number
  private cos: Float32Array
  private sin: Float32Array
  private rev: Uint32Array
  constructor(n: number) {
    this.n = n
    this.cos = new Float32Array(n / 2)
    this.sin = new Float32Array(n / 2)
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n)
      this.sin[i] = Math.sin((2 * Math.PI * i) / n)
    }
    this.rev = new Uint32Array(n)
    const bits = Math.log2(n)
    for (let i = 0; i < n; i++) {
      let r = 0
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b)
      this.rev[i] = r
    }
  }
  transform(re: Float32Array, im: Float32Array) {
    const { n, rev, cos, sin } = this
    for (let i = 0; i < n; i++) {
      const j = rev[i]
      if (j > i) {
        const a = re[i]; re[i] = re[j]; re[j] = a
        const b = im[i]; im[i] = im[j]; im[j] = b
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1
      const step = n / size
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half
          const tr = re[l] * cos[k] + im[l] * sin[k]
          const ti = im[l] * cos[k] - re[l] * sin[k]
          re[l] = re[j] - tr; im[l] = im[j] - ti
          re[j] += tr; im[j] += ti
        }
      }
    }
  }
}
