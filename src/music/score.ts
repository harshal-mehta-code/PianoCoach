import { chord, chordFingers, midi, mod12, voice, whiteIndex, scaleNotes, SCALES, type Hand } from './theory.ts'

export interface Note {
  t: number // start, in beats
  d: number // length, in beats
  midi: number
  hand: Hand
  finger?: number
}
export interface Score {
  id: string
  title: string
  beats: number // per bar
  pickup: number // beats before the first full bar
  length: number // in beats
  bpm: number // comfortable performance tempo
  notes: Note[]
  chords: { t: number; name: string }[]
}

/**
 * Tiny text notation:
 *   E4          one beat          E4:2     two beats      -:1   rest
 *   [C3 E3]:2   together          E4^3     finger 3       |     bar line (checked)
 *   @C4         put the hand here: thumb (right) or little finger (left) on C4
 */
export function parse(text: string, hand: Hand, beats: number, pickup = 0): { notes: Note[]; length: number } {
  const tokens = text.match(/\[[^\]]+\](?::[\d.]+)?|\S+/g) ?? []
  const notes: Note[] = []
  let t = 0
  let pos: number | null = null
  const finger = (n: number, explicit?: string): number | undefined => {
    if (explicit) return +explicit
    if (pos === null) return undefined
    const off = whiteIndex(n) - whiteIndex(pos)
    const f = hand === 'R' ? off + 1 : 5 - off
    if (f < 1 || f > 5) throw new Error(`Note ${n} is outside the hand position at beat ${t} in "${text.slice(0, 40)}"`)
    return f
  }
  for (const tok of tokens) {
    if (tok === '|') {
      const inBar = (t - pickup) / beats
      if (Math.abs(inBar - Math.round(inBar)) > 1e-6) throw new Error(`Bar line at beat ${t} does not land on a bar in "${text.slice(0, 60)}"`)
      continue
    }
    if (tok[0] === '@') { pos = midi(tok.slice(1)); continue }
    const m = /^(.*?)(?::([\d.]+))?$/.exec(tok)!
    const d = m[2] ? +m[2] : 1
    if (m[1] !== '-') {
      for (const one of m[1].replace(/[[\]]/g, '').split(/\s+/)) {
        const [name, f] = one.split('^')
        const n = midi(name)
        notes.push({ t, d, midi: n, hand, finger: finger(n, f) })
      }
    }
    t += d
  }
  return { notes, length: t }
}

/** "C | F,C | F:2,G:1" -> timed chord changes. */
export function parseChords(text: string, beats: number, pickup = 0) {
  const out: { t: number; d: number; name: string }[] = []
  text.split('|').map(s => s.trim()).filter(Boolean).forEach((bar, i) => {
    const parts = bar.split(',').map(s => s.trim())
    let t = pickup + i * beats
    for (const p of parts) {
      const [name, len] = p.split(':')
      const d = len ? +len : beats / parts.length
      if (name !== '-') { chord(name); out.push({ t, d, name }) }
      t += d
    }
  })
  return out
}

export type LeftStyle = 'none' | 'root' | 'block' | 'broken' | 'custom'

/** Picks the inversion that moves the left hand least and keeps it below the melody. */
export function smoothVoicings(names: string[], top = 59): { name: string; notes: number[] }[] {
  let prev: number[] | null = null
  return names.map(name => {
    const c = chord(name)
    const base = name.split('/')[0]
    const spell = (pc: number) => ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'][pc]
    const rootPcs = chord(base).pcs
    let best: { name: string; notes: number[] } | null = null
    let bestCost = 1e9
    for (let inv = 0; inv < rootPcs.length; inv++) {
      const nm = inv === 0 ? base : `${base}/${spell(rootPcs[inv])}`
      for (const floor of [45, 57]) {
        const v = voice(nm, floor)
        if (v[v.length - 1] > top || v[0] < 45) continue
        const cost = prev
          ? v.reduce((s, n, i) => s + Math.abs(n - (prev![i] ?? prev![prev!.length - 1])), 0) + (inv ? 0.5 : 0)
          : inv * 3 + Math.abs(v[0] - 48)
        if (cost < bestCost) { bestCost = cost; best = { name: nm, notes: v } }
      }
    }
    if (!best) best = { name: c.name, notes: voice(c.name, 45) }
    prev = best.notes
    return best
  })
}

/** Builds a left-hand part from chord symbols. */
export function leftHand(chords: { t: number; d: number; name: string }[], style: LeftStyle, beats: number): Note[] {
  if (style === 'none' || style === 'custom') return []
  if (style === 'root') {
    return chords.map(c => {
      let n = 45
      while (mod12(n) !== chord(c.name).pcs[0]) n++
      const off = whiteIndex(n) - whiteIndex(48)
      return { t: c.t, d: c.d, midi: n, hand: 'L' as Hand, finger: Math.min(5, Math.max(1, 5 - off)) }
    })
  }
  const voiced = smoothVoicings(chords.map(c => c.name))
  const out: Note[] = []
  chords.forEach((c, i) => {
    const v = voiced[i]
    const f = chordFingers(v.name, 'L')
    if (style === 'block' || c.d < 2) {
      v.notes.forEach((n, k) => out.push({ t: c.t, d: c.d, midi: n, hand: 'L', finger: f[k] }))
      return
    }
    const seq = beats === 3 ? [[0], [1, 2], [1, 2]] : [[0], [1], [2], [1]]
    for (let b = 0; b < c.d; b++) {
      for (const k of seq[b % seq.length]) out.push({ t: c.t + b, d: 1, midi: v.notes[k], hand: 'L', finger: f[k] })
    }
  })
  return out
}

export const byTime = (a: Note, b: Note) => a.t - b.t || a.midi - b.midi

export function makeScore(o: {
  id: string; title: string; beats?: number; pickup?: number; bpm: number
  right?: string; left?: string; chords?: string; leftStyle?: LeftStyle
}): Score {
  const beats = o.beats ?? 4
  const pickup = o.pickup ?? 0
  const r = o.right ? parse(o.right, 'R', beats, pickup) : { notes: [], length: 0 }
  const l = o.left ? parse(o.left, 'L', beats, pickup) : { notes: [], length: 0 }
  const ch = o.chords ? parseChords(o.chords, beats, pickup) : []
  const auto = leftHand(ch, o.leftStyle ?? 'none', beats)
  const length = Math.max(r.length, l.length, ...ch.map(c => c.t + c.d), 0)
  return {
    id: o.id, title: o.title, beats, pickup, bpm: o.bpm,
    length: pickup + Math.ceil((length - pickup) / beats - 1e-6) * beats,
    notes: [...r.notes, ...l.notes, ...auto].sort(byTime),
    chords: ch.map(({ t, name }) => ({ t, name })),
  }
}

export function scaleScore(id: string, hands: 'R' | 'L' | 'LR'): Score {
  const notes: Note[] = []
  for (const h of ['R', 'L'] as Hand[]) {
    if (!hands.includes(h)) continue
    const seq = scaleNotes(id, h, hands === 'LR' && h === 'L' ? scaleNotes(id, 'R')[0].midi - 12 : undefined)
    seq.forEach((n, i) => notes.push({ t: i, d: i === seq.length - 1 ? 2 : 1, midi: n.midi, finger: n.finger, hand: h }))
  }
  return { id: `scale-${id}-${hands}`, title: `${SCALES[id].name} scale`, beats: 4, pickup: 0, length: 16, bpm: 80, notes: notes.sort(byTime), chords: [] }
}

/** Broken chord up and down: 1-3-5-8 shape. */
export function arpeggioScore(name: string, hand: Hand): Score {
  const v = voice(name, hand === 'R' ? 60 : 45)
  const up = [...v, v[0] + 12]
  const f = hand === 'R' ? [1, 2, 3, 5] : [5, 3, 2, 1]
  const seq = [...up.map((n, i) => ({ n, f: f[i] })), ...up.slice(0, -1).map((n, i) => ({ n, f: f[i] })).reverse()]
  return {
    id: `arp-${name}-${hand}`, title: `${name} arpeggio`, beats: 4, pickup: 0, length: 8, bpm: 80, chords: [{ t: 0, name }],
    notes: seq.map((s, i) => ({ t: i, d: i === seq.length - 1 ? 2 : 1, midi: s.n, finger: s.f, hand })),
  }
}

export function progressionScore(names: string[], hand: Hand, opts: { smooth?: boolean; repeat?: number; beatsEach?: number } = {}): Score {
  const each = opts.beatsEach ?? 4
  const list = Array.from({ length: opts.repeat ?? 1 }, () => names).flat()
  const v = opts.smooth && hand === 'L' ? smoothVoicings(list) : list.map(n => ({ name: n, notes: voice(n, hand === 'R' ? 60 : 45) }))
  const notes: Note[] = []
  v.forEach((c, i) => {
    const f = chordFingers(c.name, hand)
    c.notes.forEach((n, k) => notes.push({ t: i * each, d: each, midi: n, hand, finger: f[k] }))
  })
  return { id: `prog-${names.join('-')}-${hand}`, title: names.join(' – '), beats: 4, pickup: 0, length: list.length * each, bpm: 80, notes, chords: list.map((name, i) => ({ t: i * each, name })) }
}

/* ---------- views on a score ---------- */

export const barOf = (s: Score, t: number) => Math.floor((t - s.pickup) / s.beats + 1e-6)
export const barCount = (s: Score) => Math.ceil((s.length - s.pickup) / s.beats - 1e-6)

/** Keep only some bars and/or one hand. Times stay on the original grid, shifted so the slice starts at 0. */
export function slice(s: Score, bars: [number, number] | null, hands: 'R' | 'L' | 'LR'): Score {
  let notes = s.notes.filter(n => hands.includes(n.hand))
  if (!bars) return { ...s, notes }
  const from = bars[0] <= 0 ? (bars[0] < 0 ? 0 : s.pickup) : s.pickup + bars[0] * s.beats
  const to = s.pickup + (bars[1] + 1) * s.beats
  notes = notes.filter(n => n.t >= from - 1e-6 && n.t < to - 1e-6).map(n => ({ ...n, t: n.t - from }))
  return {
    ...s, notes, pickup: bars[0] < 0 ? s.pickup : 0, length: to - from,
    chords: s.chords.filter(c => c.t >= from - 1e-6 && c.t < to - 1e-6).map(c => ({ ...c, t: c.t - from })),
  }
}

/** Groups notes that start together. */
export function moments(s: Score): { t: number; notes: Note[] }[] {
  const out: { t: number; notes: Note[] }[] = []
  for (const n of s.notes) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.t - n.t) < 1e-3) last.notes.push(n)
    else out.push({ t: n.t, notes: [n] })
  }
  return out
}

export function transpose(s: Score, by: number): Score {
  return { ...s, notes: s.notes.map(n => ({ ...n, midi: n.midi + by, finger: undefined })), chords: [] }
}
