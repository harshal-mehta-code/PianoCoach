import { makeScore, type LeftStyle, type Score } from './score.ts'

export interface Song {
  id: string
  title: string
  by: string
  style: 'Bollywood style' | 'Pop style' | 'Classic'
  /** 1 easiest – 5 hardest, for the melody itself. */
  level: number
  beats?: number
  pickup?: number
  bpm: number
  right: string
  left?: string // hand-written left hand, used at the top level
  chords: string
  blurb: string
}

export const SONGS: Song[] = [
  {
    id: 'mary', title: 'Mary Had a Little Lamb', by: 'Traditional', style: 'Classic', level: 1, bpm: 100,
    blurb: 'Your first tune: four notes, one hand position.',
    right: '@C4 E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 | E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4',
    chords: 'C | C | G | C | C | C | G | C',
  },
  {
    id: 'ode', title: 'Ode to Joy', by: 'Beethoven', style: 'Classic', level: 1, bpm: 100,
    blurb: 'Five notes, no hand movement, instantly recognizable.',
    right: `@C4 E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 |
      E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2`,
    chords: 'C | G | C | G | C | G | C | G,C',
  },
  {
    id: 'saints', title: 'When the Saints Go Marching In', by: 'Traditional', style: 'Classic', level: 1, bpm: 120,
    blurb: 'Learn to wait through rests and come in on time.',
    right: `@C4 -:1 C4 E4 F4 | G4:4 | -:1 C4 E4 F4 | G4:4 | -:1 C4 E4 F4 | G4:2 E4:2 | C4:2 E4:2 | D4:4 |
      -:1 E4 E4 D4 | C4:3 C4 | E4:2 G4 G4 | G4 F4:3 | -:2 E4 F4 | G4:2 E4:2 | C4:2 D4:2 | C4:4`,
    chords: 'C | C | C | C | C | C | C | G | G | C | C | F | F | C | G | C',
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', by: 'Traditional', style: 'Classic', level: 2, bpm: 100,
    blurb: 'Your first small stretch and hand shift.',
    right: `C4^1 C4^1 G4^4 G4^4 | A4^5 A4^5 G4^4:2 | F4^4 F4^4 E4^3 E4^3 | D4^2 D4^2 C4^1:2 |
      G4^5 G4^5 F4^4 F4^4 | E4^3 E4^3 D4^2:2 | G4^5 G4^5 F4^4 F4^4 | E4^3 E4^3 D4^2:2 |
      C4^1 C4^1 G4^4 G4^4 | A4^5 A4^5 G4^4:2 | F4^4 F4^4 E4^3 E4^3 | D4^2 D4^2 C4^1:2`,
    chords: 'C | F,C | F,C | G,C | C,F | C,G | C,F | C,G | C | F,C | F,C | G,C',
  },
  {
    id: 'jingle', title: 'Jingle Bells (chorus)', by: 'J. Pierpont', style: 'Classic', level: 2, bpm: 120,
    blurb: 'All in one hand position, but it moves.',
    right: `@C4 E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 |
      E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4`,
    chords: 'C | C | C | C | F | C | G | G | C | C | C | C | F | C | G | C',
  },
  {
    id: 'marine', title: 'Marine Drive', by: 'PianoCoach original', style: 'Bollywood style', level: 2, bpm: 92,
    blurb: 'A warm, singable tune over the C–G–Am–F chords.',
    right: `@C4 E4:1.5 F4:0.5 G4:2 | G4 F4 E4 D4 | E4:1.5 D4:0.5 C4:2 | C4 D4 E4 F4 |
      E4:1.5 F4:0.5 G4:2 | G4 F4 D4:2 | E4 D4 C4 E4 | D4:2 C4:2 |
      G4:1.5 G4:0.5 F4 E4 | D4:3 E4 | C4:1.5 C4:0.5 D4 E4 | F4:4 |
      E4:1.5 F4:0.5 G4:2 | G4 F4 D4:2 | E4 D4 C4 D4 | C4:4`,
    chords: 'C | G | Am | F | C | G | Am | F,C | C | G | Am | F | C | G | Am,G | C',
  },
  {
    id: 'skyline', title: 'Neon Skyline', by: 'PianoCoach original', style: 'Pop style', level: 2, bpm: 96,
    blurb: 'A pop hook with off-beat notes.',
    right: `@C4 G4:0.5 G4:0.5 E4 G4:0.5 E4:0.5 D4 | D4:0.5 E4:0.5 D4 -:2 | E4:0.5 E4:0.5 C4 E4:0.5 D4:0.5 C4 | C4:0.5 D4:0.5 F4 E4:2 |
      G4:0.5 G4:0.5 E4 G4:0.5 E4:0.5 D4 | D4:0.5 E4:0.5 G4 -:2 | E4:0.5 E4:0.5 C4 E4:0.5 D4:0.5 C4 | F4 E4 D4 C4 |
      G4:3 E4 | D4:3 E4 | C4:3 D4 | F4:2 E4:2 | G4:3 E4 | D4:3 G4 | E4:2 D4:2 | C4:4`,
    chords: 'C | G | Am | F | C | G | Am | F | C | G | Am | F | C | G | Am,G | C',
  },
  {
    id: 'birthday', title: 'Happy Birthday', by: 'Traditional', style: 'Classic', level: 3, beats: 3, pickup: 1, bpm: 100,
    blurb: 'The one everyone will ask you to play.',
    right: `C4^1:0.5 C4^1:0.5 | D4^2 C4^1 F4^4 | E4^3:2 C4^1:0.5 C4^1:0.5 | D4^2 C4^1 G4^5 | F4^4:2 C4^1:0.5 C4^1:0.5 |
      C5^5 A4^3 F4^1 | E4^2 D4^1 Bb4^4:0.5 Bb4^4:0.5 | A4^3 F4^1 G4^2 | F4^1:3`,
    chords: 'F | C | C | F | F | Bb | F:2,C:1 | F',
  },
  {
    id: 'auld', title: 'Auld Lang Syne', by: 'Traditional', style: 'Classic', level: 3, pickup: 1, bpm: 96,
    blurb: 'Long notes and a gentle swing between them.',
    right: `C4^1 | F4^2:1.5 F4^2:0.5 F4^2 A4^4 | G4^3:1.5 F4^2:0.5 G4^3 A4^4 | F4^1:1.5 F4^1:0.5 A4^3 C5^5 | D5^5:3 D5^5 |
      C5^4:1.5 A4^2:0.5 A4^2 F4^1 | G4^2:1.5 F4^1:0.5 G4^2 A4^3 | F4^3:1.5 D4^2:0.5 D4^2 C4^1 | F4^2:3 -`,
    chords: 'F | C | F | Bb | F | C | Bb,C | F',
  },
  {
    id: 'grace', title: 'Amazing Grace', by: 'Traditional', style: 'Classic', level: 3, beats: 3, pickup: 1, bpm: 84,
    blurb: 'Slow, expressive and lovely with broken chords.',
    right: `C4^1 | F4^2:2 A4^4:0.5 F4^2:0.5 | A4^4:2 G4^3 | F4^2:2 D4^1 | C4^1:2 C4^1 |
      F4^2:2 A4^4:0.5 F4^2:0.5 | A4^3:2 G4^2 | C5^5:3 | -:2 A4^3 | C5^5:2 A4^3:0.5 F4^1:0.5 | A4^4:2 G4^3 | F4^2:2 D4^1 | C4^1:2 C4^1 |
      F4^2:2 A4^4:0.5 F4^2:0.5 | A4^4:2 G4^3 | F4^2:3 | -:2`,
    chords: 'F | F | Bb | F | F | F | C | C | F | F | Bb | F | F | C | F | F',
  },
  {
    id: 'monsoon', title: 'Monsoon Evening', by: 'PianoCoach original', style: 'Bollywood style', level: 3, bpm: 76,
    blurb: 'A slow filmi ballad in A minor. Let the long notes breathe.',
    right: `@A4 A4:1.5 B4:0.5 C5:2 | C5 B4 A4:2 | E5:1.5 D5:0.5 C5:2 | D5 C5 B4:2 |
      A4:1.5 B4:0.5 C5:2 | C5 D5 C5:2 | E5 D5 C5 B4 | B4:4 |
      C5:1.5 D5:0.5 E5:2 | E5 D5 C5:2 | C5:1.5 D5:0.5 E5 C5 | D5:2 B4:2 |
      A4:1.5 B4:0.5 C5:2 | C5 D5 C5 A4 | C5 B4 D5 B4 | A4:4`,
    chords: 'Am | F | C | G | Am | F | C | G | Am | F | C | G | Am | F | C,G | Am',
  },
  {
    id: 'coffee', title: 'Coffee at Midnight', by: 'PianoCoach original', style: 'Pop style', level: 3, bpm: 80,
    blurb: 'A gentle pop ballad over C–Am–F–G.',
    right: `@E4 G4:1.5 E4:0.5 G4 A4 | G4:1.5 E4:0.5 E4:2 | A4:1.5 F4:0.5 A4 B4 | A4:2 G4:2 |
      G4:1.5 E4:0.5 G4 A4 | B4:1.5 A4:0.5 A4:2 | A4 G4 F4 A4 | G4:4 |
      @G4 C5:2 B4 C5 | A4:3 G4 | A4:2 G4 A4 | B4:4 | C5:2 B4 C5 | D5:1.5 C5:0.5 C5 A4 | A4 G4 A4 B4 | C5:4`,
    chords: 'C | Am | F | G | C | Am | F | G | C | Am | F | G | C | Am | F,G | C',
  },
  {
    id: 'canon', title: 'Canon in D (in C)', by: 'Pachelbel', style: 'Classic', level: 3, bpm: 84,
    blurb: 'The chord pattern behind dozens of pop songs.',
    right: `E5^5:2 D5^4:2 | C5^3:2 B4^2:2 | A4^1:2 G4^1:2 | A4^2:2 B4^3:2 |
      C5^5:2 B4^4:2 | A4^3:2 G4^2:2 | F4^1:2 E4^1:2 | F4^2:2 G4^3:2 |
      C5^3 E5^5 D5^4 B4^2 | C5^4 A4^2 B4^3 G4^1 | A4^3 F4^1 G4^2 E4^1 | F4^2 A4^4 G4^3 B4^5 | C5^5:4`,
    chords: 'C,G | Am,Em | F,C | F,G | C,G | Am,Em | F,C | F,G | C,G | Am,Em | F,C | F,G | C',
  },
  {
    id: 'mehfil', title: 'Mehfil', by: 'PianoCoach original', style: 'Bollywood style', level: 4, bpm: 88,
    blurb: 'Uses the G♯ of A harmonic minor for that classic Hindi-film color.',
    right: `E4^1 A4^2 B4^3 C5^4 | B4^3:1.5 A4^2:0.5 G#4^1:2 | A4^2 B4^3 C5^4 D5^5 | C5^4:1.5 B4^3:0.5 A4^2:2 |
      A4^1 C5^3 D5^4 E5^5 | F5^5:1.5 E5^4:0.5 D5^3:2 | E5^5 D5^4 C5^3 B4^2 | G#4^1:2 B4^3:2 |
      C5^4:0.5 B4^3:0.5 A4^2 A4^2:2 | D5^5:0.5 C5^4:0.5 B4^3 B4^3:2 | C5^4 B4^3 A4^2 G#4^1 | A4^2:4`,
    chords: 'Am | E | Am | Am | Am | Dm | Am | E | Am | G | Am,E | Am',
  },
  {
    id: 'greensleeves', title: 'Greensleeves', by: 'Traditional', style: 'Classic', level: 4, beats: 3, pickup: 1, bpm: 100,
    blurb: 'A minor-key waltz with a wide-ranging melody.',
    right: `A4^1 | C5^3:2 D5^4 | E5^5:1.5 F5^5:0.5 E5^4 | D5^3:2 B4^1 | G4^1:1.5 A4^2:0.5 B4^3 | C5^4:2 A4^2 | A4^2:1.5 G#4^1:0.5 A4^2 | B4^3:2 G#4^1 | E4^1:2 A4^2 |
      C5^3:2 D5^4 | E5^5:1.5 F5^5:0.5 E5^4 | D5^3:2 B4^1 | G4^1:1.5 A4^2:0.5 B4^3 | C5^4:1.5 B4^3:0.5 A4^2 | G#4^3:1.5 F#4^2:0.5 G#4^3 | A4^4:3 | -:2`,
    chords: 'Am | Am | G | G | Am | Am | E | E | Am | Am | G | G | Am | E | Am | Am',
  },
  {
    id: 'elise', title: 'Für Elise (opening)', by: 'Beethoven', style: 'Classic', level: 5, beats: 3, pickup: 1, bpm: 100,
    blurb: 'The famous theme, with the original rolling left hand.',
    right: `E5^5:0.5 D#5^4:0.5 | E5^5:0.5 D#5^4:0.5 E5^5:0.5 B4^2:0.5 D5^4:0.5 C5^3:0.5 | A4^1:1.5 C4^1:0.5 E4^2:0.5 A4^5:0.5 | B4^5:1.5 E4^1:0.5 G#4^3:0.5 B4^5:0.5 | C5^5:1.5 E4^1:0.5 E5^5:0.5 D#5^4:0.5 |
      E5^5:0.5 D#5^4:0.5 E5^5:0.5 B4^2:0.5 D5^4:0.5 C5^3:0.5 | A4^1:1.5 C4^1:0.5 E4^2:0.5 A4^5:0.5 | B4^5:1.5 E4^1:0.5 C5^5:0.5 B4^4:0.5 | A4^3:3`,
    left: `-:1 | -:3 | A2^5:0.5 E3^2:0.5 A3^1:0.5 -:1.5 | E2^5:0.5 E3^2:0.5 G#3^1:0.5 -:1.5 | A2^5:0.5 E3^2:0.5 A3^1:0.5 -:1.5 |
      -:3 | A2^5:0.5 E3^2:0.5 A3^1:0.5 -:1.5 | E2^5:0.5 E3^2:0.5 G#3^1:0.5 -:1.5 | A2^5:3`,
    chords: 'Am | Am | E | Am | Am | Am | E | Am',
  },
]

export const LEVELS: { style: LeftStyle; name: string; hint: string }[] = [
  { style: 'none', name: 'Melody', hint: 'Right hand only' },
  { style: 'root', name: 'Bass notes', hint: 'Add one left-hand note per chord' },
  { style: 'block', name: 'Full chords', hint: 'Left hand plays whole chords' },
  { style: 'broken', name: 'Flowing', hint: 'Left hand rolls through each chord' },
]

export const song = (id: string) => SONGS.find(s => s.id === id)!

export function songScore(id: string, level: number): Score {
  const s = song(id)
  const custom = level === 3 && s.left
  return makeScore({
    ...s, left: custom ? s.left : undefined,
    leftStyle: custom ? 'custom' : LEVELS[level].style,
  })
}

/** Real songs that beginner chord charts write with these chords. Chord names only: no melody or lyrics. */
export const CHORD_SETS: { id: string; chords: string[]; title: string; songs: { name: string; by: string; tag: 'Bollywood' | 'Pop' }[]; exact: string }[] = [
  {
    id: 'cgamf', chords: ['C', 'G', 'Am', 'F'], title: 'The four-chord loop',
    exact: 'The pop songs loop these in order. For the Bollywood songs, the same chords come in a different order, so look up the chart.',
    songs: [
      { name: 'Channa Mereya', by: 'Arijit Singh', tag: 'Bollywood' },
      { name: 'Raabta', by: 'Arijit Singh', tag: 'Bollywood' },
      { name: 'Let It Be', by: 'The Beatles', tag: 'Pop' },
      { name: "I'm Yours", by: 'Jason Mraz', tag: 'Pop' },
      { name: 'With or Without You', by: 'U2', tag: 'Pop' },
      { name: 'Someone Like You (chorus)', by: 'Adele', tag: 'Pop' },
    ],
  },
  {
    id: 'amfcg', chords: ['Am', 'F', 'C', 'G'], title: 'The emotional loop',
    exact: 'Same four chords, starting on the sad one.',
    songs: [
      { name: 'Despacito', by: 'Luis Fonsi', tag: 'Pop' },
      { name: 'Apologize', by: 'OneRepublic', tag: 'Pop' },
      { name: 'Zombie', by: 'The Cranberries', tag: 'Pop' },
    ],
  },
  {
    id: 'camfg', chords: ['C', 'Am', 'F', 'G'], title: 'The classic ballad loop',
    exact: 'Often two bars on each chord.',
    songs: [
      { name: 'Stand By Me', by: 'Ben E. King', tag: 'Pop' },
      { name: 'Perfect (verse)', by: 'Ed Sheeran', tag: 'Pop' },
    ],
  },
  {
    id: 'gemcd', chords: ['G', 'Em', 'C', 'D'], title: 'The loop in G',
    exact: 'Kabira uses these four chords. Look up a chart for the exact order.',
    songs: [{ name: 'Kabira', by: 'Tochi Raina & Rekha Bhardwaj', tag: 'Bollywood' }],
  },
  {
    id: 'emd', chords: ['Em', 'Am', 'D', 'Bm', 'C'], title: 'The next step up',
    exact: 'Five chords, including Bm. Look up a chart for the exact order.',
    songs: [{ name: 'Tum Hi Ho', by: 'Arijit Singh', tag: 'Bollywood' }],
  },
]
