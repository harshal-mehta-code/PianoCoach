/** Turns a raw Strike into "which expected keys were hit, which other keys were clearly played". */
import { LOWEST, HIGHEST, type Strike } from './detector.ts'

/** Overtones: a real key at n also puts energy at n + these. */
const OVERTONES = [12, 19, 24, 28, 31, 34, 36, 38, 40]

export interface Judgement {
  hit: number[]
  wrong: number[]
}

const at = (a: Float32Array, n: number) => (n < LOWEST || n > HIGHEST ? 0 : a[n - LOWEST])

export function judge(s: Strike, expected: number[], ringing: number[] = []): Judgement {
  const hit = expected.filter(n => {
    const v = at(s.after, n)
    // neighbours share spectrum; the true key must win against the semitone on each side
    const side = Math.max(at(s.after, n - 1), at(s.after, n + 1))
    const sideExpected = expected.includes(n - 1) || expected.includes(n + 1)
    if (!sideExpected && side > v * 1.3) return false
    // a repeated key may still be ringing from last time, so it only has to hold its level
    return v > 0.13 && v > at(s.before, n) * 0.85
  })
  const known = [...expected.filter(n => at(s.after, n) > 0.13), ...ringing]
  const wrong: number[] = []
  for (const n of s.notes) {
    if (expected.includes(n)) continue
    const v = at(s.after, n)
    if (v < 0.38 || v < at(s.before, n) * 1.5) continue
    if (ringing.includes(n)) continue
    const base = [...known, ...wrong]
    if (base.some(k => OVERTONES.includes(n - k) || n - k === -12)) continue
    // smear from a much louder neighbour
    if (base.some(k => Math.abs(n - k) === 1 && at(s.after, k) > v * 1.4)) continue
    wrong.push(n)
  }
  return { hit, wrong }
}

/** Best guess at what was played with no expectation at all (free play, chord naming). */
export function transcribe(s: Strike): number[] {
  const out: number[] = []
  for (const n of [...s.notes].sort((a, b) => a - b)) {
    const v = at(s.after, n)
    if (v < 0.25) continue
    // an octave/twelfth above a stronger note is probably just its overtone
    if (out.some(k => OVERTONES.includes(n - k) && at(s.after, k) > v * (n - k === 12 ? 1.25 : 1))) continue
    if (out.some(k => n - k === 1 && at(s.after, k) > v)) continue
    out.push(n)
  }
  return out
}
