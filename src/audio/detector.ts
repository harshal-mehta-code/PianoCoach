/**
 * Hears which piano keys were struck from a raw microphone signal.
 *
 *   1. The signal is decimated to ~16 kHz.
 *   2. A fast log-spectral-flux detector finds the moment of each key strike.
 *   3. Shortly after each strike, the spectrum is explained as a sum of
 *      per-key harmonic templates (non-negative, KL divergence). Comparing the
 *      explanation before and after the strike tells us what is *new*.
 *
 * Pure DSP with no browser APIs, so it can be tested on recorded samples.
 */
import { FFT } from './fft.ts'

export const LOWEST = 36 // C2, the lowest key on a 61-key keyboard
export const HIGHEST = 96 // C7
const KEYS = HIGHEST - LOWEST + 1

export interface Strike {
  /** Seconds, in the same clock as the times passed to push(). */
  time: number
  /** Keys that were newly struck, strongest first. */
  notes: number[]
  /** Activation per key after the strike, normalized so the strongest key is 1. */
  after: Float32Array
  /** Activation per key before the strike, on the same scale. */
  before: Float32Array
  /** Loudness (RMS) after the strike. */
  level: number
}

const DECAYS = [0.45, 0.68, 0.88]
const FRAME = 4096
const F_MIN = 60
const F_MAX = 4200
const FLUX_N = 512

export class Detector {
  readonly rate: number
  private factor: number
  private fir: Float32Array
  private firBuf: Float32Array
  private firPos = 0
  private phase = 0

  private ring: Float32Array
  private written = 0
  private startTime: number | null = null

  private fft = new FFT(FRAME)
  private re = new Float32Array(FRAME)
  private im = new Float32Array(FRAME)
  private loBin: number
  private bins: number
  private templates: Float32Array[] = []
  private tLo: Int32Array
  private tHi: Int32Array
  private tKey: Int32Array

  private fluxFft = new FFT(FLUX_N)
  private fluxRe = new Float32Array(FLUX_N)
  private fluxIm = new Float32Array(FLUX_N)
  private fluxWin = new Float32Array(FLUX_N)
  private fluxHop: number
  private nextFlux: number
  private specHist: Float32Array[] = []
  private fluxHist: number[] = []
  private levelHist: number[] = []
  private noise = 1e-4
  private lastOnset = -1e9
  private pending: number[] = []

  /** Samples of audio looked at after a strike. */
  private segLen: number
  onStrike: (s: Strike) => void = () => {}
  level = 0

  constructor(sampleRate: number) {
    this.factor = Math.max(1, Math.round(sampleRate / 16000))
    this.rate = sampleRate / this.factor
    // windowed-sinc low-pass
    const taps = this.factor === 1 ? 1 : 16 * this.factor + 1
    this.fir = new Float32Array(taps)
    let sum = 0
    const fc = 0.45 / this.factor
    for (let i = 0; i < taps; i++) {
      const x = i - (taps - 1) / 2
      const s = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x)
      const w = taps === 1 ? 1 : 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1))
      this.fir[i] = s * w
      sum += this.fir[i]
    }
    for (let i = 0; i < taps; i++) this.fir[i] /= sum
    this.firBuf = new Float32Array(taps)

    this.ring = new Float32Array(1 << 15) // ~2 s
    this.segLen = Math.round(this.rate * 0.17)
    this.fluxHop = Math.round(this.rate * 0.008)
    this.nextFlux = FLUX_N
    for (let i = 0; i < FLUX_N; i++) this.fluxWin[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FLUX_N)

    const hz = this.rate / FRAME
    this.loBin = Math.floor(F_MIN / hz)
    this.bins = Math.ceil(F_MAX / hz) - this.loBin
    this.tLo = new Int32Array(KEYS * DECAYS.length)
    this.tHi = new Int32Array(KEYS * DECAYS.length)
    this.tKey = new Int32Array(KEYS * DECAYS.length)
    this.buildTemplates()
  }

  private buildTemplates() {
    // The shape one pure partial makes through our analysis window.
    const hz = this.rate / FRAME
    const L = this.segLen
    const lobe = (df: number) => {
      // Hann window transform magnitude at an offset of df Hz
      const x = (df * L) / this.rate
      const sinc = (v: number) => (Math.abs(v) < 1e-6 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v))
      return Math.abs(sinc(x) + 0.5 * sinc(x - 1) + 0.5 * sinc(x + 1))
    }
    const reach = (2.2 * this.rate) / L
    let t = 0
    for (let k = 0; k < KEYS; k++) {
      const f0 = 440 * Math.pow(2, (k + LOWEST - 69) / 12)
      const B = 0.00025 * Math.pow(2, (k + LOWEST - 60) / 14) // string stiffness
      for (const d of DECAYS) {
        const w = new Float32Array(this.bins)
        let lo = this.bins
        let hi = 0
        for (let h = 1; h <= 24; h++) {
          const f = h * f0 * Math.sqrt(1 + B * h * h)
          if (f > F_MAX) break
          // small speakers and phone mics lose low fundamentals
          const roll = 1 / (1 + Math.pow(110 / f, 3))
          const amp = Math.pow(d, h - 1) * roll
          const a = Math.max(0, Math.floor((f - reach) / hz) - this.loBin)
          const b = Math.min(this.bins - 1, Math.ceil((f + reach) / hz) - this.loBin)
          for (let i = a; i <= b; i++) w[i] += amp * lobe((i + this.loBin) * hz - f)
          lo = Math.min(lo, a)
          hi = Math.max(hi, b)
        }
        let s = 0
        for (let i = 0; i < this.bins; i++) s += w[i]
        for (let i = 0; i < this.bins; i++) w[i] /= s || 1
        this.templates.push(w)
        this.tLo[t] = lo
        this.tHi[t] = hi
        this.tKey[t] = k
        t++
      }
    }
  }

  /** Feed raw samples; `time` is the clock time of the first sample in the block. */
  push(block: Float32Array, time: number) {
    if (this.startTime === null) this.startTime = time
    // keep the clock honest if blocks were dropped
    const expected = this.startTime + this.written / this.rate
    if (Math.abs(expected - time) > 0.05) this.startTime = time - this.written / this.rate

    const { fir, firBuf, factor, ring } = this
    const taps = fir.length
    for (let i = 0; i < block.length; i++) {
      firBuf[this.firPos] = block[i]
      this.firPos = (this.firPos + 1) % taps
      if (++this.phase === factor) {
        this.phase = 0
        let y = 0
        let p = this.firPos
        for (let j = 0; j < taps; j++) {
          y += fir[j] * firBuf[p]
          if (++p === taps) p = 0
        }
        ring[this.written & (ring.length - 1)] = y
        this.written++
        if (this.written >= this.nextFlux) {
          this.fluxStep()
          this.nextFlux += this.fluxHop
        }
        while (this.pending.length && this.written >= this.pending[0] + this.segLen) {
          this.analyse(this.pending.shift()!)
        }
      }
    }
  }

  private fluxStep() {
    const { fluxRe, fluxIm, fluxWin, ring } = this
    const mask = ring.length - 1
    const start = this.written - FLUX_N
    let e = 0
    for (let i = 0; i < FLUX_N; i++) {
      const v = ring[(start + i) & mask]
      e += v * v
      fluxRe[i] = v * fluxWin[i]
      fluxIm[i] = 0
    }
    const rms = Math.sqrt(e / FLUX_N)
    this.level = rms
    // slow noise-floor tracker: falls quickly, rises very slowly
    this.noise = rms < this.noise ? this.noise * 0.9 + rms * 0.1 : this.noise * 1.0015
    this.noise = Math.min(Math.max(this.noise, 2e-5), 0.02)

    this.fluxFft.transform(fluxRe, fluxIm)
    const top = Math.floor((F_MAX / this.rate) * FLUX_N)
    const ref = this.noise * Math.sqrt(FLUX_N) * 1.5
    const spec = new Float32Array(top)
    for (let i = 2; i < top; i++) {
      spec[i] = Math.log(1 + Math.hypot(fluxRe[i], fluxIm[i]) / ref)
    }
    const prev = this.specHist[this.specHist.length - 3]
    let flux = 0
    if (prev) for (let i = 2; i < top; i++) flux += Math.max(0, spec[i] - prev[i])
    flux /= top
    this.specHist.push(spec)
    if (this.specHist.length > 6) this.specHist.shift()
    this.fluxHist.push(flux)
    this.levelHist.push(rms)
    if (this.fluxHist.length > 40) this.fluxHist.shift()
    if (this.levelHist.length > 40) this.levelHist.shift()

    // peak-pick with one frame of look-ahead
    const h = this.fluxHist
    const n = h.length
    if (n < 5) return
    const c = h[n - 2]
    if (c < h[n - 1] || c < h[n - 3]) return
    const sorted = h.slice(0, n - 2).sort((a, b) => a - b)
    const median = sorted[sorted.length >> 1]
    if (c < 0.16 + 1.6 * median) return
    if (Math.max(rms, this.levelHist[n - 2]) < this.noise * 3 + 1e-4) return
    // the strike lands near the end of the flux window
    const at = this.written - this.fluxHop - Math.round(FLUX_N * 0.45)
    if (at - this.lastOnset < this.rate * 0.07) return
    this.lastOnset = at
    this.pending.push(at)
  }

  /** Magnitude spectrum of segLen samples starting at `start`. */
  private spectrum(start: number, out: Float32Array): number {
    const { re, im, ring, segLen } = this
    const mask = ring.length - 1
    re.fill(0)
    im.fill(0)
    let e = 0
    for (let i = 0; i < segLen; i++) {
      const at = start + i
      const v = at < 0 || at < this.written - ring.length ? 0 : ring[at & mask]
      e += v * v
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / segLen))
    }
    this.fft.transform(re, im)
    for (let i = 0; i < this.bins; i++) out[i] = Math.hypot(re[i + this.loBin], im[i + this.loBin])
    return Math.sqrt(e / segLen)
  }

  private explain(v: Float32Array): Float32Array {
    const T = this.templates.length
    const h = new Float32Array(T)
    let total = 0
    for (let i = 0; i < this.bins; i++) total += v[i]
    const floor = (total / this.bins) * 0.08 + 1e-9
    h.fill(total / T)
    const wh = new Float32Array(this.bins)
    for (let iter = 0; iter < 40; iter++) {
      wh.fill(floor)
      for (let t = 0; t < T; t++) {
        const a = h[t]
        if (a < total * 1e-6) continue
        const w = this.templates[t]
        for (let i = this.tLo[t], e = this.tHi[t]; i <= e; i++) wh[i] += a * w[i]
      }
      for (let i = 0; i < this.bins; i++) wh[i] = v[i] / wh[i]
      for (let t = 0; t < T; t++) {
        const a = h[t]
        if (a < total * 1e-6) continue
        const w = this.templates[t]
        let g = 0
        for (let i = this.tLo[t], e = this.tHi[t]; i <= e; i++) g += w[i] * wh[i]
        h[t] = a * g
      }
    }
    const keys = new Float32Array(KEYS)
    for (let t = 0; t < T; t++) keys[this.tKey[t]] += h[t]
    return keys
  }

  private analyse(at: number) {
    const post = new Float32Array(this.bins)
    const pre = new Float32Array(this.bins)
    const level = this.spectrum(at + Math.round(this.rate * 0.004), post)
    this.spectrum(at - this.segLen - Math.round(this.rate * 0.004), pre)
    for (let i = 0; i < this.bins; i++) { post[i] = Math.pow(post[i], 0.8); pre[i] = Math.pow(pre[i], 0.8) }
    const a = this.explain(post)
    const b = this.explain(pre)
    let max = 1e-9
    for (let k = 0; k < KEYS; k++) max = Math.max(max, a[k])
    const notes: number[] = []
    for (let k = 0; k < KEYS; k++) {
      a[k] /= max
      b[k] /= max
    }
    for (let k = 0; k < KEYS; k++) {
      if (a[k] > 0.22 && a[k] > b[k] * 1.25) notes.push(k + LOWEST)
    }
    notes.sort((x, y) => a[y - LOWEST] - a[x - LOWEST])
    this.onStrike({
      time: (this.startTime ?? 0) + at / this.rate,
      notes, after: a, before: b, level,
    })
  }
}
