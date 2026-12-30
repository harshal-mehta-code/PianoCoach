/**
 * Follows one run through some music, in either of two modes:
 *   wait  - time stands still until the right keys are pressed
 *   tempo - time moves; each strike is matched to the nearest expected note
 * Knows nothing about the screen; the UI reads its public fields every frame.
 */
import { judge } from '../audio/judge.ts'
import type { InputEvent } from '../audio/input.ts'
import { barCount, barOf, moments, type Note, type Score } from '../music/score.ts'
import type { RunResult } from './types.ts'

export type Mark = 'todo' | 'hit' | 'miss'

export class Runner {
  readonly score: Score
  readonly mode: 'wait' | 'tempo'
  readonly bpm: number
  readonly marks: Mark[]
  /** Keys pressed by mistake: midi -> time, for a brief red flash. */
  readonly wrongKeys = new Map<number, number>()
  done = false
  onChange: () => void = () => {}
  onDone: (r: RunResult) => void = () => {}

  private moms: { t: number; idx: number[] }[]
  private cur = 0 // current moment (wait mode)
  private t0 = 0 // clock time of beat 0 (tempo mode)
  private beganAt = 0
  private wrong = 0
  private wrongByBar = new Map<number, number>()
  private offsets: number[] = []
  private hitTimes = new Map<number, number>()
  private wrongHere = false
  private latency: number

  constructor(score: Score, mode: 'wait' | 'tempo', bpm: number, latency = 0) {
    this.score = score
    this.mode = mode
    this.bpm = bpm
    this.latency = latency
    this.marks = score.notes.map(() => 'todo')
    let i = 0
    this.moms = moments(score).map(m => ({ t: m.t, idx: m.notes.map(() => i++) }))
  }

  private get beat() { return 60 / this.bpm }

  start(clock: number) {
    this.t0 = clock
    this.beganAt = clock
  }

  /** Position in beats. */
  beatAt(clock: number): number {
    if (this.mode === 'tempo') return (clock - this.t0) / this.beat
    return this.moms[Math.min(this.cur, this.moms.length - 1)]?.t ?? 0
  }

  /** Notes to show on the keyboard right now. */
  expected(clock: number): Note[] {
    const n = this.score.notes
    if (this.mode === 'wait') return this.moms[this.cur]?.idx.filter(i => this.marks[i] === 'todo').map(i => n[i]) ?? []
    const b = this.beatAt(clock)
    return n.filter((x, i) => this.marks[i] !== 'miss' && b > x.t - 0.12 && b < x.t + Math.min(x.d, 1) * 0.8)
  }

  input(e: InputEvent) {
    if (this.done) return
    if (this.mode === 'wait') this.inputWait(e)
    else this.inputTempo(e)
  }

  private countWrong(midi: number, time: number, t: number) {
    this.wrongKeys.set(midi, time)
    this.wrong++
    const bar = Math.max(0, barOf(this.score, t))
    this.wrongByBar.set(bar, (this.wrongByBar.get(bar) ?? 0) + 1)
  }

  private inputWait(e: InputEvent) {
    const m = this.moms[this.cur]
    if (!m) return
    if (e.time < this.beganAt) return
    const notes = this.score.notes
    const prev = this.cur > 0 ? this.moms[this.cur - 1].idx.map(i => notes[i].midi) : []
    const want = m.idx.map(i => notes[i].midi)
    let hit: number[]
    let wrong: number[]
    if (e.type === 'strike') {
      const j = judge(e.strike, want, prev)
      hit = j.hit
      wrong = hit.length === want.length ? [] : j.wrong
    } else {
      hit = want.filter(w => w === e.midi)
      wrong = want.includes(e.midi) ? [] : [e.midi]
    }
    for (const i of m.idx) {
      if (hit.includes(notes[i].midi)) { this.marks[i] = 'hit'; this.hitTimes.set(i, e.time) }
      // a chord must be pressed together: let go of keys struck long ago
      else if (this.marks[i] === 'hit' && e.time - (this.hitTimes.get(i) ?? 0) > 2) this.marks[i] = 'todo'
    }
    if (wrong.length) {
      this.wrongKeys.set(wrong[0], e.time)
      if (!this.wrongHere) { this.countWrong(wrong[0], e.time, m.t); this.wrongHere = true }
    }
    if (m.idx.every(i => this.marks[i] === 'hit')) this.advance(e.time)
    this.onChange()
  }

  private advance(clock: number) {
    this.cur++
    this.wrongHere = false
    if (this.cur >= this.moms.length) this.finish(clock)
  }

  /** "I played it": moves on when the mic missed something. */
  skip(clock: number) {
    if (this.mode !== 'wait' || this.done) return
    for (const i of this.moms[this.cur]?.idx ?? []) this.marks[i] = 'hit'
    this.advance(clock)
    this.onChange()
  }

  private window(i: number) {
    // up to a third of a second, but never closer to a neighbour than to this note
    const t = this.score.notes[i].t
    let gap = 4
    for (const m of this.moms) if (m.t !== t) gap = Math.min(gap, Math.abs(m.t - t))
    return Math.min(0.34, gap * this.beat * 0.55)
  }

  private inputTempo(e: InputEvent) {
    const notes = this.score.notes
    const time = e.time - (e.type === 'strike' ? this.latency : 0)
    const b = this.beatAt(time)
    if (b < -0.7) return
    const near: number[] = []
    notes.forEach((n, i) => {
      if (this.marks[i] !== 'hit' && Math.abs(n.t - b) * this.beat <= this.window(i)) near.push(i)
    })
    // keys still sounding or just about to be needed are never "wrong"
    const around = notes.filter(n => n.t - 1 <= b && n.t + n.d + 0.5 >= b).map(n => n.midi)
    let hit: number[]
    let wrong: number[]
    const want = [...new Set(near.map(i => notes[i].midi))]
    if (e.type === 'strike') {
      const j = judge(e.strike, want, around)
      hit = j.hit
      wrong = j.wrong
    } else {
      hit = want.filter(w => w === e.midi)
      wrong = want.includes(e.midi) || around.includes(e.midi) ? [] : [e.midi]
    }
    for (const midi of hit) {
      const i = near.filter(k => notes[k].midi === midi).sort((x, y) => Math.abs(notes[x].t - b) - Math.abs(notes[y].t - b))[0]
      this.marks[i] = 'hit'
      this.offsets.push((b - notes[i].t) * this.beat)
    }
    if (wrong.length && b < this.score.length) this.countWrong(wrong[0], e.time, Math.max(0, b))
    this.onChange()
  }

  /** Call every frame. */
  update(clock: number) {
    for (const [k, t] of this.wrongKeys) if (clock - t > 0.6) this.wrongKeys.delete(k)
    if (this.mode !== 'tempo' || this.done) return
    const notes = this.score.notes
    const b = this.beatAt(clock)
    // strikes reach us a little after they happen, so be patient before calling a miss
    const patience = this.latency + 0.3
    notes.forEach((n, i) => {
      if (this.marks[i] === 'todo' && (b - n.t) * this.beat > this.window(i) + patience) this.marks[i] = 'miss'
    })
    if (b * this.beat > this.score.length * this.beat + 0.15 && this.marks.every(m => m !== 'todo')) this.finish(clock)
  }

  private finish(clock: number) {
    this.done = true
    const notes = this.score.notes
    const bars = Array.from({ length: Math.max(1, barCount(this.score)) }, (_, bar) => ({ bar, total: 0, hits: 0, wrong: this.wrongByBar.get(bar) ?? 0 }))
    const hands = { R: { total: 0, hits: 0 }, L: { total: 0, hits: 0 } }
    notes.forEach((n, i) => {
      const ok = this.marks[i] === 'hit' ? 1 : 0
      const bar = bars[Math.min(bars.length - 1, Math.max(0, barOf(this.score, n.t)))]
      bar.total++; bar.hits += ok
      hands[n.hand].total++; hands[n.hand].hits += ok
    })
    this.onDone({
      mode: this.mode, bpm: this.bpm, total: notes.length, hits: hands.R.hits + hands.L.hits, wrong: this.wrong,
      offsets: this.offsets, bars, hands, seconds: clock - this.beganAt,
    })
  }
}

/** Learns the microphone's delay from a run: a steady lag is the device, not the player. */
export function learnLatency(cur: number, offsets: number[]): number {
  if (offsets.length < 6) return cur
  const s = [...offsets].sort((a, b) => a - b)
  const mid = s[s.length >> 1]
  const spread = s[Math.floor(s.length * 0.8)] - s[Math.floor(s.length * 0.2)]
  if (spread > 0.14) return cur
  return Math.min(0.25, Math.max(0, cur + mid * 0.5))
}
