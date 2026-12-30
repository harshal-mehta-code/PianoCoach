import { describe, expect, it } from 'vitest'
import { Detector, type Strike } from '../src/audio/detector'
import { judge } from '../src/audio/judge'
import type { InputEvent } from '../src/audio/input'
import { learnLatency, Runner } from '../src/coach/runner'
import type { RunResult } from '../src/coach/types'
import { songScore } from '../src/music/songs'
import { progressionScore, type Score } from '../src/music/score'

const SR = 48000
/** Additive piano-ish tones: enough to test the plumbing end to end without sample files. */
function synth(events: { at: number; notes: number[]; dur: number }[], secs: number) {
  const x = new Float32Array(secs * SR)
  for (const e of events) for (const n of e.notes) {
    const f0 = 440 * 2 ** ((n - 69) / 12)
    const start = Math.round(e.at * SR), len = Math.round(e.dur * SR)
    for (let h = 1; h <= 10 && f0 * h < 6000; h++) {
      const a = 0.05 * 0.6 ** (h - 1), w = (2 * Math.PI * f0 * h) / SR
      for (let i = 0; i < len && start + i < x.length; i++) {
        const env = Math.min(1, i / 150) * Math.exp((-i / SR) * (1.5 + h * 0.4)) * Math.min(1, (len - i) / 1500)
        x[start + i] += a * env * Math.sin(w * i + h)
      }
    }
  }
  for (let i = 0; i < x.length; i++) x[i] += (Math.random() - 0.5) * 0.001
  return x
}
function listen(x: Float32Array, sr = SR): Strike[] {
  const d = new Detector(sr), out: Strike[] = []
  d.onStrike = s => out.push(s)
  for (let i = 0; i + 1024 <= x.length; i += 1024) d.push(x.subarray(i, i + 1024), i / sr)
  return out
}

describe('detector', () => {
  it('hears single notes, repeats and chords at the right time', () => {
    const ev = [[60], [60], [64], [48, 52, 55], [45, 48, 52, 64], [47, 50, 55]].map((notes, i) => ({ at: 0.5 + i * 0.6, notes, dur: 0.5 }))
    const got = listen(synth(ev, 4.5))
    expect(got).toHaveLength(ev.length)
    ev.forEach((e, i) => {
      expect(Math.abs(got[i].time - e.at)).toBeLessThan(0.04)
      expect(judge(got[i], e.notes, i ? ev[i - 1].notes : [])).toEqual({ hit: e.notes, wrong: [] })
    })
  })
  it('is not fooled by a neighbour, a missing chord note, or the wrong octave', () => {
    const [a, b, c] = listen(synth([{ at: 0.5, notes: [61], dur: 0.5 }, { at: 1.2, notes: [48, 52], dur: 0.5 }, { at: 1.9, notes: [72], dur: 0.5 }], 2.8))
    expect(judge(a, [60])).toEqual({ hit: [], wrong: [61] })
    expect(judge(b, [48, 52, 55]).hit).toEqual([48, 52])
    expect(judge(c, [60]).hit).toEqual([])
  })
  it('stays quiet for silence, hiss and our own metronome tick', () => {
    const x = synth([], 3)
    for (let k = 0; k < 5; k++) for (let i = 0; i < 2200; i++) x[24000 * (k + 1) + i] += 0.08 * Math.exp(-(((i - 900) / 350) ** 2)) * Math.sin((2 * Math.PI * 7300 * i) / SR)
    expect(listen(x)).toHaveLength(0)
  })
})

const key = (midi: number, time: number): InputEvent => ({ type: 'key', midi, time, source: 'midi' })

/** Plays a score through the real detector and runner. */
function perform(score: Score, bpm: number, alter: (notes: number[], i: number) => number[] = n => n, lag = 0): RunResult {
  const beat = 60 / bpm, lead = 1
  const by = new Map<number, { notes: number[]; dur: number }>()
  for (const n of score.notes) {
    const e = by.get(n.t) ?? { notes: [], dur: n.d * beat * 0.9 }
    e.notes.push(n.midi); by.set(n.t, e)
  }
  const ev = [...by].map(([t, e], i) => ({ at: lead + t * beat + lag, notes: alter(e.notes, i), dur: e.dur })).filter(e => e.notes.length)
  const strikes = listen(synth(ev, lead + score.length * beat + 1))
  const r = new Runner(score, 'tempo', bpm, 0)
  let res: RunResult | null = null
  r.onDone = x => { res = x }
  r.start(lead)
  let k = 0
  for (let t = 0; t < lead + score.length * beat + 3 && !res; t += 1 / 60) {
    while (k < strikes.length && strikes[k].time + 0.19 < t) r.input({ type: 'strike', time: strikes[k].time, strike: strikes[k++] })
    r.update(t)
  }
  return res!
}

describe('following a performance', () => {
  it('gives a clean two-handed performance nearly full marks', () => {
    const r = perform(songScore('ode', 1), 80)
    expect(r.hits / r.total).toBeGreaterThan(0.95)
    expect(r.wrong).toBeLessThanOrEqual(1)
  })
  it('follows full chords under a melody', () => {
    const r = perform(songScore('marine', 2), 66)
    expect(r.hits / r.total).toBeGreaterThan(0.9)
  })
  it('notices skipped notes and wrong notes', () => {
    const skip = perform(songScore('ode', 0), 80, (n, i) => (i % 3 === 0 ? [] : n))
    expect(skip.hits / skip.total).toBeLessThan(0.75)
    const wrong = perform(songScore('ode', 0), 80, (n, i) => (i % 4 === 0 ? [n[0] + 3] : n))
    expect(wrong.hits / wrong.total).toBeLessThan(0.85)
    expect(wrong.wrong).toBeGreaterThan(2)
  })
  it('measures lateness, and learns a steady device delay', () => {
    const r = perform(songScore('ode', 0), 70, n => n, 0.12)
    const mid = [...r.offsets].sort((a, b) => a - b)[r.offsets.length >> 1]
    expect(mid).toBeGreaterThan(0.08)
    let l = 0
    for (let i = 0; i < 6; i++) l = learnLatency(l, r.offsets.map(o => o - l))
    expect(l).toBeCloseTo(mid, 1)
  })
})

describe('wait mode', () => {
  it('waits, counts a wrong key once, and wants chord notes together', () => {
    const r = new Runner(progressionScore(['C', 'G'], 'L'), 'wait', 60)
    let res: RunResult | null = null
    r.onDone = x => { res = x }
    r.start(0)
    r.input(key(50, 1)); r.input(key(50, 1.2))
    r.input(key(48, 2)); r.input(key(52, 5)); r.input(key(55, 5.1))
    expect(r.expected(5.2).map(n => n.midi)).toEqual([48])
    r.input(key(48, 5.2))
    expect(r.expected(6).map(n => n.midi)).toEqual([55, 59, 62])
    r.skip(7)
    expect(res).toMatchObject({ hits: 6, total: 6, wrong: 1 })
  })
})
