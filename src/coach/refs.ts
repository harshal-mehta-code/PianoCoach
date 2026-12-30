import { arpeggioScore, makeScore, progressionScore, scaleScore, slice, type Score } from '../music/score.ts'
import { songScore } from '../music/songs.ts'
import type { Hands, ScoreRef } from './types.ts'
import { getState } from './store.ts'

export function scoreOf(ref: ScoreRef): Score {
  switch (ref.type) {
    case 'song': return songScore(ref.id, ref.level)
    case 'scale': return scaleScore(ref.id, ref.hands)
    case 'arp': return arpeggioScore(ref.chord, ref.hand)
    case 'prog': return progressionScore(ref.chords, ref.hand, { smooth: ref.smooth, repeat: ref.repeat })
    case 'text': return makeScore({ id: ref.title, title: ref.title, bpm: ref.bpm, beats: ref.beats, right: ref.right, left: ref.left })
    case 'import': {
      const i = getState().imports.find(x => x.id === ref.id)
      if (!i) return scaleScore('C', 'R')
      const notes = i.notes.map(([t, d, midi, h]) => ({ t, d, midi, hand: h ? ('L' as const) : ('R' as const) }))
      const end = Math.max(...notes.map(n => n.t + n.d))
      return { id: i.id, title: i.title, beats: i.beats, pickup: 0, bpm: i.bpm, notes, chords: [], length: Math.ceil(end / i.beats - 1e-6) * i.beats }
    }
  }
}

export const handsOf = (s: Score): Hands => {
  const r = s.notes.some(n => n.hand === 'R'), l = s.notes.some(n => n.hand === 'L')
  return r && l ? 'LR' : l ? 'L' : 'R'
}

export const cut = (s: Score, bars: [number, number] | null | undefined, hands: Hands) => slice(s, bars ?? null, hands)
