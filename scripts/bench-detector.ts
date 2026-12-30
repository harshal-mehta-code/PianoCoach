// Offline check of the detector on real piano recordings mixed into chords.
// usage: node scripts/bench-detector.ts <dir-of-raw-f32-48k> [n]
import { readFileSync, readdirSync } from 'node:fs'
import { Detector, LOWEST, type Strike } from '../src/audio/detector.ts'

const dir = process.argv[2]
const N = +(process.argv[3] ?? 150)
const names = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
const bank = new Map<number, Float32Array>()
for (const f of readdirSync(dir)) {
  const m = /^([A-G]s?)(\d)\.raw$/.exec(f)!
  const b = readFileSync(`${dir}/${f}`)
  bank.set(names.indexOf(m[1]) + 12 * (+m[2] + 1), new Float32Array(b.buffer, b.byteOffset, b.length / 4))
}
let seed = 7
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const SR = 48000
function tone(p: number, len: number): Float32Array {
  let best = 0, d = 99
  for (const k of bank.keys()) if (Math.abs(k - p) < d) { d = Math.abs(k - p); best = k }
  const src = bank.get(best)!, r = Math.pow(2, (p - best) / 12)
  let on = 0; let pk = 0
  for (const v of src) pk = Math.max(pk, Math.abs(v))
  while (Math.abs(src[on]) < pk * 0.05) on++
  on = Math.max(0, on - 100)
  const out = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const x = on + i * r, j = x | 0
    if (j + 1 >= src.length) break
    const rel = i > len - 2400 ? (len - i) / 2400 : 1
    out[i] = (src[j] + (src[j + 1] - src[j]) * (x - j)) / pk * rel
  }
  return out
}
function room(x: Float32Array, noise: number) {
  // tablet-ish mic: high-pass ~150 Hz, gentle top roll-off, a few reflections, hiss
  const y = new Float32Array(x.length)
  let lp = 0, hp = 0, px = 0
  const taps = [[1100, .35], [2300, .25], [4100, .18], [7000, .12]]
  for (let i = 0; i < x.length; i++) {
    let v = x[i]
    for (const [d, g] of taps) if (i >= d) v += g * x[i - d]
    hp = 0.98 * (hp + v - px); px = v
    lp += 0.6 * (hp - lp)
    y[i] = lp * 0.12 + (rnd() - 0.5) * noise
  }
  return y
}
export function play(events: { at: number; notes: number[]; dur: number }[], secs: number, noise = 0.002) {
  const x = new Float32Array(secs * SR)
  for (const e of events) for (const n of e.notes) {
    const t = tone(n, (e.dur * SR) | 0), g = 0.5 + 0.5 * rnd(), off = ((e.at + rnd() * 0.02) * SR) | 0
    for (let i = 0; i < t.length && off + i < x.length; i++) x[off + i] += t[i] * g
  }
  const y = room(x, noise)
  const det = new Detector(SR)
  const out: Strike[] = []
  det.onStrike = s => out.push(s)
  for (let i = 0; i + 1024 <= y.length; i += 1024) det.push(y.subarray(i, i + 1024), i / SR)
  return out
}
const kinds: Record<string, () => number[]> = {
  single: () => [48 + Math.floor(rnd() * 32)],
  lowSingle: () => [38 + Math.floor(rnd() * 12)],
  triadL: () => { const r = 48 + Math.floor(rnd() * 10); return rnd() < .5 ? [r, r + 4, r + 7] : [r, r + 3, r + 7] },
  triadR: () => { const r = 60 + Math.floor(rnd() * 10); return rnd() < .5 ? [r, r + 4, r + 7] : [r, r + 3, r + 7] },
  seventh: () => { const r = 52 + Math.floor(rnd() * 10); return [r, r + 4, r + 7, r + 10] },
  bassMel: () => [40 + Math.floor(rnd() * 14), 62 + Math.floor(rnd() * 14)],
  lowTriad: () => { const v = [[45, 48, 52], [45, 48, 53], [47, 50, 55], [48, 52, 55], [48, 53, 57], [45, 50, 53]]; return v[Math.floor(rnd() * 6)] },
  repeat: () => [64],
  repeatC: () => [48, 52, 55],
  chordMel: () => { const r = 48 + Math.floor(rnd() * 8); return [...(rnd() < .5 ? [r, r + 4, r + 7] : [r, r + 3, r + 7]), 64 + Math.floor(rnd() * 12)] },
}
import { judge, transcribe } from '../src/audio/judge.ts'
const T0 = performance.now()
const row = (label: string, o: Record<string, string>) => console.log(label.padEnd(10), Object.entries(o).map(([k, v]) => `${k} ${v}`).join('  '))
for (const [name, gen] of Object.entries(kinds)) {
  if (process.argv[4] && !process.argv[4].split(',').includes(name)) continue
  // per event: played correctly / one key a semitone or tone off / one key left out / octave off
  const c = { ok: 0, okN: 0, falseWrong: 0, offCaught: 0, offN: 0, offNamed: 0, missCaught: 0, missN: 0, octCaught: 0, octN: 0, free: 0 }
  for (let j = 0; j < N / 10; j++) {
    const want = Array.from({ length: 10 }, gen)
    const mode = want.map((w, i) => ['ok', 'ok', 'off', w.length > 1 ? 'miss' : 'oct'][i % 4])
    const played = want.map((w, i) => {
      const k = Math.floor(rnd() * w.length)
      if (mode[i] === 'off') { let d = 0; while (!d || w.includes(w[k] + d)) d = Math.floor(rnd() * 5) - 2; return w.map((n, a) => a === k ? n + d : n) }
      if (mode[i] === 'miss') return w.filter((_, a) => a !== k)
      if (mode[i] === 'oct') return [w[0] + (rnd() < .5 && w[0] > 48 ? -12 : 12)]
      return w
    })
    const got = play(played.map((notes, i) => ({ at: 0.6 + i * 0.7, notes, dur: 0.5 + rnd() * 0.3 })), 8.2)
    want.forEach((w, i) => {
      const near = got.filter(s => s.time > 0.55 + i * 0.7 && s.time < 0.72 + i * 0.7)
      const js = near.map(s => judge(s, w, i ? played[i - 1] : []))
      const hit = new Set(js.flatMap(x => x.hit)), wrong = js.flatMap(x => x.wrong)
      const all = w.every(n => hit.has(n))
      if (mode[i] === 'ok') { c.okN++; if (all) c.ok++; if (wrong.length) c.falseWrong++
        if (near[0] && transcribe(near[0]).join() === [...w].sort((a, b) => a - b).join()) c.free++ }
      if (mode[i] === 'off') { c.offN++; if (!all) c.offCaught++; if (wrong.length) c.offNamed++ }
      if (mode[i] === 'miss') { c.missN++; if (!all) c.missCaught++ }
      if (mode[i] === 'oct') { c.octN++; if (!all) c.octCaught++ }
    })
  }
  const pc = (a: number, b: number) => b ? (100 * a / b).toFixed(0) + '%' : '-'
  row(name, { accepted: pc(c.ok, c.okN), falseWrong: pc(c.falseWrong, c.okN), wrongKeyCaught: pc(c.offCaught, c.offN), wrongKeyNamed: pc(c.offNamed, c.offN), missingCaught: pc(c.missCaught, c.missN), octaveCaught: pc(c.octCaught, c.octN), freeExact: pc(c.free, c.okN) })
}
console.log('s', ((performance.now() - T0) / 1000).toFixed(1))
