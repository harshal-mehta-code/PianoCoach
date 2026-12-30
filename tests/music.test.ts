import { describe, expect, it } from 'vitest'
import { chord, isBlack, mod12, nameChord, SCALES, scaleNotes, voice } from '../src/music/theory'
import { barCount, leftHand, moments, parseChords, scaleScore, slice, smoothVoicings } from '../src/music/score'
import { CHORD_SETS, SONGS, songScore } from '../src/music/songs'

describe('theory', () => {
  it('spells chords', () => {
    expect(voice('C', 60)).toEqual([60, 64, 67])
    expect(voice('F/C', 48)).toEqual([48, 53, 57])
    expect(voice('Am', 45)).toEqual([45, 48, 52])
    expect(chord('Bb').pcs).toEqual([10, 2, 5])
  })
  it('names what was played', () => {
    expect(nameChord([60, 64, 67])).toBe('C')
    expect(nameChord([57, 60, 64])).toBe('Am')
    expect(nameChord([64, 67, 72])).toBe('C/E')
    expect(nameChord([55, 59, 62, 65])).toBe('G7')
    expect(nameChord([60, 64])).toBeNull()
  })
  it('scale fingerings never put the thumb or little finger on a black key', () => {
    for (const id of Object.keys(SCALES)) for (const h of ['R', 'L'] as const) for (const n of scaleNotes(id, h)) {
      if (n.finger === 1 || n.finger === 5) expect(isBlack(n.midi), `${id} ${h} ${n.midi}`).toBe(false)
    }
  })
})

describe('songs', () => {
  for (const s of SONGS) for (const level of [0, 1, 2, 3]) {
    it(`${s.id} level ${level} is playable`, () => {
      const sc = songScore(s.id, level)
      expect(sc.notes.length).toBeGreaterThan(10)
      expect(s.chords.split('|').length, 'bars of chords vs melody').toBe(barCount(sc))
      for (const n of sc.notes) {
        expect(n.finger, JSON.stringify(n)).toBeGreaterThanOrEqual(1)
        expect(n.finger).toBeLessThanOrEqual(5)
        expect(n.midi).toBeGreaterThanOrEqual(36)
        expect(n.midi).toBeLessThanOrEqual(96)
      }
      for (const m of moments(sc)) {
        // no key asked of both hands at once, and no hand asked to stretch past an octave
        expect(new Set(m.notes.map(n => n.midi)).size).toBe(m.notes.length)
        for (const h of ['R', 'L']) {
          const ns = m.notes.filter(n => n.hand === h)
          if (ns.length) expect(Math.max(...ns.map(n => n.midi)) - Math.min(...ns.map(n => n.midi))).toBeLessThanOrEqual(12)
          expect(new Set(ns.map(n => n.finger)).size).toBe(ns.length)
        }
        const l = m.notes.filter(n => n.hand === 'L').map(n => n.midi)
        const r = m.notes.filter(n => n.hand === 'R').map(n => n.midi)
        if (l.length && r.length) expect(Math.max(...l)).toBeLessThan(Math.min(...r))
      }
    })
  }
  it('melodies mostly agree with their chords on the strong beat', () => {
    for (const s of SONGS) {
      const sc = songScore(s.id, 0)
      const ch = parseChords(s.chords, s.beats ?? 4, s.pickup ?? 0)
      let ok = 0, all = 0
      for (const c of ch) {
        const n = sc.notes.find(x => Math.abs(x.t - c.t) < 0.01)
        if (!n) continue
        all++
        if (chord(c.name).pcs.includes(mod12(n.midi))) ok++
      }
      expect(ok / all, s.id).toBeGreaterThan(0.6)
    }
  })
  it('chord sets parse', () => CHORD_SETS.forEach(c => c.chords.forEach(chord)))
})

describe('arranging', () => {
  it('moves the left hand very little between chords', () => {
    const v = smoothVoicings(['C', 'G', 'Am', 'F'])
    for (let i = 1; i < v.length; i++) {
      const move = v[i].notes.reduce((s, n, k) => s + Math.abs(n - v[i - 1].notes[k]), 0)
      expect(move).toBeLessThanOrEqual(9)
    }
  })
  it('broken chords fill the bar', () => expect(leftHand(parseChords('C', 4), 'broken', 4)).toHaveLength(4))
  it('slices bars back to beat zero', () => {
    const s = slice(songScore('birthday', 1), [1, 2], 'LR')
    expect(s.notes[0].t).toBe(0)
    expect(s.length).toBe(6)
    expect(slice(scaleScore('C', 'LR'), null, 'R').notes.every(n => n.hand === 'R')).toBe(true)
  })
})
