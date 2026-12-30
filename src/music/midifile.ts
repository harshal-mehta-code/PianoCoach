/** Reads a .mid file and reduces it to something two beginner hands can play. */
import { isBlack } from './theory.ts'

export interface MidiTrack { name: string; notes: { t: number; d: number; midi: number }[] }
export interface MidiSong { tracks: MidiTrack[]; bpm: number; beats: number }

export function readMidi(buf: ArrayBuffer): MidiSong {
  const v = new DataView(buf)
  const str = (p: number, n: number) => String.fromCharCode(...new Uint8Array(buf, p, n))
  if (buf.byteLength < 14 || str(0, 4) !== 'MThd') throw new Error('not midi')
  const n = v.getUint16(10)
  const div = v.getUint16(12)
  if (div & 0x8000 || !div) throw new Error('smpte')
  let p = 8 + v.getUint32(4)
  let bpm = 100
  let beats = 4
  let gotTempo = false
  const parts = new Map<string, MidiTrack>()
  for (let k = 0; k < n && p + 8 <= buf.byteLength; k++) {
    const end = Math.min(buf.byteLength, p + 8 + v.getUint32(p + 4))
    const isTrack = str(p, 4) === 'MTrk'
    p += 8
    if (!isTrack) { p = end; continue }
    let time = 0
    let status = 0
    let name = ''
    const open = new Map<number, { t: number; tr: MidiTrack }>()
    const vlq = () => { let x = 0, b; do { b = v.getUint8(p++); x = (x << 7) | (b & 127) } while (b & 128 && p < end); return x }
    while (p < end) {
      time += vlq()
      if (p >= end) break
      const b = v.getUint8(p)
      if (b & 128) { status = b; p++ }
      if (status === 0xff) {
        const type = v.getUint8(p++)
        const len = vlq()
        if (type === 3 && !name) name = str(p, len)
        if (type === 0x51 && !gotTempo) { bpm = Math.round(60e6 / ((v.getUint8(p) << 16) | v.getUint16(p + 1))); gotTempo = true }
        if (type === 0x58 && time === 0) { const num = v.getUint8(p), den = 2 ** v.getUint8(p + 1); beats = Math.max(2, Math.min(6, Math.round((num * 4) / den) || 4)) }
        p += len
        status = 0
      } else if (status === 0xf0 || status === 0xf7) {
        p += vlq()
        status = 0
      } else {
        const kind = status & 0xf0
        const ch = status & 15
        const a = v.getUint8(p++)
        const c = kind === 0xc0 || kind === 0xd0 ? 0 : v.getUint8(p++)
        if (ch === 9 || (kind !== 0x90 && kind !== 0x80)) continue
        const id = ch * 128 + a
        const was = open.get(id)
        if (was) { was.tr.notes.push({ t: was.t / div, d: (time - was.t) / div, midi: a }); open.delete(id) }
        if (kind === 0x90 && c > 0) {
          const key = `${k}/${ch}`
          let tr = parts.get(key)
          if (!tr) parts.set(key, (tr = { name: name || `Part ${parts.size + 1}`, notes: [] }))
          open.set(id, { t: time, tr })
        }
      }
    }
    p = end
  }
  const tracks = [...parts.values()].filter(t => t.notes.length > 3)
  tracks.forEach(t => t.notes.sort((x, y) => x.t - y.t || x.midi - y.midi))
  if (!tracks.length) throw new Error('no notes')
  return { tracks, bpm: Math.min(160, Math.max(50, bpm)), beats }
}

const avg = (t: MidiTrack) => t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length

/** The part most likely to be the tune: high, busy, and mostly one note at a time. */
export function guessMelody(s: MidiSong): number {
  let best = 0
  let score = -1e9
  s.tracks.forEach((t, i) => {
    const starts = new Set(t.notes.map(n => Math.round(n.t * 8))).size
    const mono = starts / t.notes.length
    const x = avg(t) / 4 + mono * 12 + Math.min(10, t.notes.length / 25) + (/(vocal|melod|lead|voice|sing)/i.test(t.name) ? 25 : 0)
    if (x > score) { score = x; best = i }
  })
  return best
}

/** Shift (−6..+5 semitones) that lands the most notes on white keys. */
export function easiestShift(notes: number[]): number {
  let best = 0
  let bestN = 1e9
  for (const by of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6]) {
    const n = notes.filter(x => isBlack(x + by)).length
    if (n < bestN) { bestN = n; best = by }
  }
  return best
}

const Q = 4 // quarter-beat grid
const q = (x: number) => Math.round(x * Q) / Q

export function simplify(s: MidiSong, melody: number, easyKey: boolean): { notes: [number, number, number, 0 | 1][]; beats: number; bpm: number } {
  const single = s.tracks.length === 1
  const all = s.tracks.flatMap(t => t.notes)
  const first = Math.floor(Math.min(...all.map(n => n.t)) / s.beats) * s.beats
  const last = first + 64 * s.beats
  const by = easyKey ? easiestShift(all.map(n => n.midi)) : 0
  const lead = single ? s.tracks[0].notes.filter(n => n.midi >= 60) : s.tracks[melody].notes
  const rest = single ? s.tracks[0].notes.filter(n => n.midi < 60) : s.tracks.filter((_, i) => i !== melody).flatMap(t => t.notes)

  // right hand: the top note at each moment, moved into a comfortable octave
  const top = new Map<number, { d: number; midi: number }>()
  for (const n of lead) {
    if (n.t < first || n.t >= last) continue
    const t = q(n.t - first)
    const old = top.get(t)
    if (!old || n.midi > old.midi) top.set(t, { d: n.d, midi: n.midi + by })
  }
  const mids = [...top.values()].map(n => n.midi).sort((a, b) => a - b)
  const mid = mids[mids.length >> 1] ?? 67
  const oct = Math.round((69 - mid) / 12) * 12
  const R = [...top].sort((a, b) => a[0] - b[0]).map(([t, n], i, arr): [number, number, number, 0 | 1] => {
    const next = arr[i + 1]?.[0] ?? t + 4
    let m = n.midi + oct
    while (m < 60) m += 12
    while (m > 88) m -= 12
    return [t, Math.max(0.25, Math.min(q(n.d) || 0.25, next - t)), m, 0]
  })
  // left hand: the lowest note on each strong beat
  const bass = new Map<number, number>()
  const grid = s.beats === 4 ? 2 : s.beats
  for (const n of rest) {
    if (n.t < first || n.t >= last) continue
    const t = Math.floor((n.t - first + 0.12) / grid) * grid
    bass.set(t, Math.min(bass.get(t) ?? 127, n.midi))
  }
  const L = [...bass].sort((a, b) => a[0] - b[0]).map(([t, m], i, arr): [number, number, number, 0 | 1] => {
    let x = m + by
    while (x < 43) x += 12
    while (x > 57) x -= 12
    return [t, Math.min(4, (arr[i + 1]?.[0] ?? t + grid) - t), x, 1]
  })
  return { notes: [...R, ...L].sort((a, b) => a[0] - b[0] || a[2] - b[2]), beats: s.beats, bpm: s.bpm }
}
