/** One AudioContext for everything: piano samples, clicks, and the clock. */
import type { Score } from '../music/score.ts'

type SessionNav = Navigator & { audioSession?: { type: string } }

let ctx: AudioContext | null = null
let master: GainNode
const buffers = new Map<number, AudioBuffer>()
let loading: Promise<void> | null = null
const live = new Set<{ src: AudioScheduledSourceNode; gain: GainNode; until: number }>()
/** Audio-clock time until which our own sound may be in the room. */
let quietAt = 0

const NAMES = ['C', 'Ds', 'Fs', 'A']

export function audio(): AudioContext {
  if (!ctx) {
    const nav = navigator as SessionNav
    // lets sound play even with the ring switch on silent
    if (nav.audioSession) try { nav.audioSession.type = 'playback' } catch { /* older iOS */ }
    ctx = new AudioContext({ latencyHint: 'interactive' })
    master = ctx.createGain()
    master.gain.value = 0.9
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 3
    master.connect(comp).connect(ctx.destination)
  }
  return ctx
}

export function setSessionType(type: 'playback' | 'play-and-record') {
  const nav = navigator as SessionNav
  if (nav.audioSession) try { nav.audioSession.type = type } catch { /* ignore */ }
}

/** Must be called from a tap at least once (iOS rule). */
export async function wake(): Promise<void> {
  const c = audio()
  if (c.state !== 'running') await Promise.race([c.resume(), new Promise(r => setTimeout(r, 600))]).catch(() => {})
}

export const now = () => audio().currentTime

export function loadPiano(): Promise<void> {
  loading ??= (async () => {
    const c = audio()
    const jobs: Promise<void>[] = []
    for (let m = 36; m <= 96; m += 3) {
      const file = `${NAMES[(m % 12) / 3]}${Math.floor(m / 12) - 1}`
      jobs.push(
        fetch(`/piano/${file}.mp3`)
          .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() })
          .then(b => c.decodeAudioData(b))
          .then(b => { buffers.set(m, b) }),
      )
    }
    const res = await Promise.allSettled(jobs)
    if (res.every(r => r.status === 'rejected')) loading = null // offline first run: try again later
  })()
  return loading
}

function track(src: AudioScheduledSourceNode, gain: GainNode, until: number, loud = true) {
  const item = { src, gain, until }
  live.add(item)
  src.onended = () => live.delete(item)
  if (loud) quietAt = Math.max(quietAt, until)
}

export function playNote(midi: number, at = 0, dur = 1, vel = 0.7) {
  const c = audio()
  const t = Math.max(c.currentTime + 0.005, at)
  const base = Math.min(96, Math.max(36, Math.round(midi / 3) * 3))
  const buf = buffers.get(base)
  const g = c.createGain()
  g.connect(master)
  const end = t + dur
  if (buf) {
    const s = c.createBufferSource()
    s.buffer = buf
    s.playbackRate.value = Math.pow(2, (midi - base) / 12)
    g.gain.setValueAtTime(vel, t)
    g.gain.setValueAtTime(vel, end)
    g.gain.exponentialRampToValueAtTime(0.001, end + 0.25)
    s.connect(g)
    s.start(t)
    s.stop(end + 0.3)
    track(s, g, end + 0.25)
  } else {
    // samples not here yet: a plain soft tone is better than silence
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vel * 0.4, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.001, end + 0.2)
    o.connect(g)
    o.start(t)
    o.stop(end + 0.25)
    track(o, g, end + 0.2)
  }
}

export function playChord(notes: number[], at = 0, dur = 1.6) {
  const t = Math.max(now() + 0.02, at)
  notes.forEach((n, i) => playNote(n, t + i * 0.012, dur, 0.55))
  return t + dur
}

/**
 * A tick. While he is playing we use a very high, short tick that the note
 * detector is deaf to, so the metronome is never mistaken for a key.
 */
export function tick(at: number, accent: boolean, whilePlaying: boolean) {
  const c = audio()
  const t = Math.max(c.currentTime, at)
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = whilePlaying ? 7300 : accent ? 1500 : 1100
  const v = whilePlaying ? (accent ? 0.22 : 0.12) : accent ? 0.4 : 0.25
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(v, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + 0.05)
  track(o, g, t + 0.05, !whilePlaying)
}

/** Plays a score; returns the audio-clock start time and total length in seconds. */
export function playScore(s: Score, bpm = s.bpm, delay = 0.15) {
  const beat = 60 / bpm
  const t0 = now() + delay
  for (const n of s.notes) playNote(n.midi, t0 + n.t * beat, n.d * beat * 0.95, n.hand === 'R' ? 0.7 : 0.45)
  return { t0, secs: s.length * beat }
}

export function hush() {
  if (!ctx) return
  const t = ctx.currentTime
  for (const x of live) {
    try {
      x.gain.gain.cancelScheduledValues(t)
      x.gain.gain.setTargetAtTime(0, t, 0.03)
      x.src.stop(t + 0.15)
    } catch { /* already stopped */ }
  }
  quietAt = Math.min(quietAt, t + 0.2)
}

/** True if the app itself was making sound at this moment. */
export const wasNoisy = (t: number) => t < quietAt + 0.12

/** Two-note chime. Also masks the mic briefly, which is fine between exercises. */
export function cheer(good: boolean) {
  const t = now() + 0.02
  if (good) [72, 76, 79].forEach((n, i) => playNote(n, t + i * 0.07, 0.35, 0.35))
  else playNote(55, t, 0.25, 0.25)
}
