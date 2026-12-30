export type Hand = 'R' | 'L'

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export const mod12 = (n: number) => ((n % 12) + 12) % 12
export const isBlack = (n: number) => [1, 3, 6, 8, 10].includes(mod12(n))
/** Note letter as printed on the key, e.g. "B♭" (flats for B♭/E♭, sharps for F♯/C♯/G♯: the common spellings). */
export const pitchName = (n: number, flats?: boolean) => {
  const p = mod12(n)
  return (flats ?? (p === 10 || p === 3) ? FLAT : SHARP)[p]
}
/** Index counting only white keys (black keys share the index of the white key below). */
export const whiteIndex = (n: number) => {
  const map = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]
  return Math.floor(n / 12) * 7 + map[mod12(n)]
}

/** "F#4", "Bb3" -> midi number. */
export function midi(s: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s)
  if (!m) throw new Error(`Bad note "${s}"`)
  return LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1)
}

/* ---------- chords ---------- */

export const QUALITIES: Record<string, { steps: number[]; label: string }> = {
  '': { steps: [0, 4, 7], label: 'major' },
  m: { steps: [0, 3, 7], label: 'minor' },
  dim: { steps: [0, 3, 6], label: 'diminished' },
  sus2: { steps: [0, 2, 7], label: 'suspended 2nd' },
  sus4: { steps: [0, 5, 7], label: 'suspended 4th' },
  '7': { steps: [0, 4, 7, 10], label: 'seventh' },
  maj7: { steps: [0, 4, 7, 11], label: 'major seventh' },
  m7: { steps: [0, 3, 7, 10], label: 'minor seventh' },
  add9: { steps: [0, 2, 4, 7], label: 'add 9' },
}

export interface Chord {
  name: string
  root: number // pitch class
  quality: string
  inversion: number
  pcs: number[] // in order from the bass
}

/** Parses "Am", "F/C", "Bbmaj7". The slash note must be a chord tone. */
export function chord(name: string): Chord {
  const m = /^([A-G])([#b]?)(maj7|m7|dim|sus2|sus4|add9|m|7|)(?:\/([A-G])([#b]?))?$/.exec(name)
  if (!m) throw new Error(`Bad chord "${name}"`)
  const acc = (a: string) => (a === '#' ? 1 : a === 'b' ? -1 : 0)
  const root = mod12(LETTER[m[1]] + acc(m[2]))
  const pcs = QUALITIES[m[3]].steps.map(s => mod12(root + s))
  let inversion = 0
  if (m[4]) {
    inversion = pcs.indexOf(mod12(LETTER[m[4]] + acc(m[5])))
    if (inversion < 0) throw new Error(`"${name}": bass is not a chord tone`)
  }
  return { name, root, quality: m[3], inversion, pcs: [...pcs.slice(inversion), ...pcs.slice(0, inversion)] }
}

/** Stack a chord upward from the lowest possible bass note at or above `floor`. */
export function voice(name: string, floor: number): number[] {
  const c = chord(name)
  let n = floor
  while (mod12(n) !== c.pcs[0]) n++
  const out = [n]
  for (const pc of c.pcs.slice(1)) {
    let k = out[out.length - 1] + 1
    while (mod12(k) !== pc) k++
    out.push(k)
  }
  return out
}

/** Standard fingering for a close-position chord, low note to high. */
export function chordFingers(name: string, hand: Hand): number[] {
  const c = chord(name)
  if (c.pcs.length === 4) return hand === 'R' ? [1, 2, 3, 5] : [5, 3, 2, 1]
  if (hand === 'R') return c.inversion === 1 ? [1, 2, 5] : [1, 3, 5]
  return c.inversion === 2 ? [5, 2, 1] : [5, 3, 1]
}

export const prettyChord = (name: string) => name.replace(/([A-G])b/g, '$1♭').replace(/#/g, '♯')

/** Default place to practice a chord: right hand from middle C up, left hand an octave below. */
export const practiceVoicing = (name: string, hand: Hand) => voice(name, hand === 'R' ? 60 : 45)

/** Finds the simplest chord name for a set of keys, or null. */
export function nameChord(notes: number[]): string | null {
  const pcs = [...new Set(notes.map(mod12))]
  if (pcs.length < 3) return null
  const bass = mod12(Math.min(...notes))
  let best: string | null = null
  let bestScore = 99
  for (const root of pcs) {
    for (const [q, { steps }] of Object.entries(QUALITIES)) {
      if (steps.length !== pcs.length) continue
      if (!steps.every(s => pcs.includes(mod12(root + s)))) continue
      const rank = Object.keys(QUALITIES).indexOf(q) + (root === bass ? 0 : 4)
      if (rank < bestScore) {
        bestScore = rank
        best = pitchName(root) + q + (root === bass ? '' : '/' + pitchName(bass))
      }
    }
  }
  return best
}

/* ---------- scales ---------- */

export interface ScaleDef {
  id: string
  name: string
  root: string // note letter
  steps: number[] // one octave including the top note
  R: number[]
  L: number[]
  note: string
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12]
const NAT_MINOR = [0, 2, 3, 5, 7, 8, 10, 12]
const HARM_MINOR = [0, 2, 3, 5, 7, 8, 11, 12]
const R_STD = [1, 2, 3, 1, 2, 3, 4, 5]
const L_STD = [5, 4, 3, 2, 1, 3, 2, 1]

export const SCALES: Record<string, ScaleDef> = {
  C: { id: 'C', name: 'C major', root: 'C', steps: MAJOR, R: R_STD, L: L_STD, note: 'All white keys.' },
  G: { id: 'G', name: 'G major', root: 'G', steps: MAJOR, R: R_STD, L: L_STD, note: 'One black key: F♯.' },
  F: { id: 'F', name: 'F major', root: 'F', steps: MAJOR, R: [1, 2, 3, 4, 1, 2, 3, 4], L: L_STD, note: 'One black key: B♭. The right hand crosses after finger 4 instead of 3.' },
  D: { id: 'D', name: 'D major', root: 'D', steps: MAJOR, R: R_STD, L: L_STD, note: 'Two black keys: F♯ and C♯.' },
  A: { id: 'A', name: 'A major', root: 'A', steps: MAJOR, R: R_STD, L: L_STD, note: 'Three black keys: C♯, F♯ and G♯.' },
  E: { id: 'E', name: 'E major', root: 'E', steps: MAJOR, R: R_STD, L: L_STD, note: 'Four black keys: F♯, G♯, C♯ and D♯.' },
  Am: { id: 'Am', name: 'A minor', root: 'A', steps: NAT_MINOR, R: R_STD, L: L_STD, note: 'All white keys, but it starts on A and sounds sadder.' },
  Em: { id: 'Em', name: 'E minor', root: 'E', steps: NAT_MINOR, R: R_STD, L: L_STD, note: 'One black key: F♯.' },
  Dm: { id: 'Dm', name: 'D minor', root: 'D', steps: NAT_MINOR, R: R_STD, L: L_STD, note: 'One black key: B♭.' },
  AmH: { id: 'AmH', name: 'A harmonic minor', root: 'A', steps: HARM_MINOR, R: R_STD, L: L_STD, note: 'Like A minor with a raised G♯. That wide gap is the sound of many Bollywood ballads.' },
}

/** One octave up and back down, with fingering. */
export function scaleNotes(id: string, hand: Hand, floor?: number) {
  const s = SCALES[id]
  const pc = LETTER[s.root]
  let base = floor ?? (hand === 'R' ? 60 : 45)
  while (mod12(base) !== pc) base++
  const f = s[hand]
  const up = s.steps.map((st, i) => ({ midi: base + st, finger: f[i] }))
  return [...up, ...up.slice(0, -1).reverse()]
}
