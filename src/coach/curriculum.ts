import { midi, prettyChord, SCALES, type Hand } from '../music/theory.ts'
import { SONGS, LEVELS, song } from '../music/songs.ts'
import type { EarGame, State, Step } from './types.ts'

export interface Lesson {
  id: string
  unit: number // 1..7 are the first-week days
  title: string
  why: string
  mins: number
  steps: Step[]
}

export const UNITS: { n: number; title: string; goal: string }[] = [
  { n: 1, title: 'Say hello to the keys', goal: 'Play a right-hand tune' },
  { n: 2, title: 'Rhythm and your first scale', goal: 'C scale, each hand' },
  { n: 3, title: 'First chords', goal: 'C, F and G with the left hand' },
  { n: 4, title: 'The four‑chord loop', goal: 'The chords behind hundreds of songs' },
  { n: 5, title: 'Two hands', goal: 'A whole song, hands together' },
  { n: 6, title: 'More keys, fuller sound', goal: 'G and F scales, smooth chord changes' },
  { n: 7, title: 'Recital day', goal: 'Record three songs' },
  { n: 8, title: 'The key of G', goal: 'Em, D and the Kabira chords' },
  { n: 9, title: 'The Bollywood sound', goal: 'Harmonic minor, Dm and E' },
  { n: 10, title: 'Flowing left hand', goal: 'Broken chords under a melody' },
  { n: 11, title: 'Arpeggios and new shapes', goal: 'Right-hand inversions' },
  { n: 12, title: 'Seventh chords', goal: 'Warmer, richer harmony' },
  { n: 13, title: 'Pop colors', goal: 'Sus chords, add9 and Bm' },
  { n: 14, title: 'Scales with both hands', goal: 'Hands-together fluency' },
  { n: 15, title: 'Showpieces', goal: 'Mehfil and Für Elise' },
]

const M = midi
const scaleStep = (id: string, hands: 'R' | 'L' | 'LR', start: number, goal: number, tip?: string): Step => ({
  k: 'play', title: `${SCALES[id].name} scale, ${hands === 'R' ? 'right hand' : hands === 'L' ? 'left hand' : 'both hands'}`, tip,
  ref: { type: 'scale', id, hands }, start, goal, skill: `scale:${id}:${hands}`,
})
const songStep = (id: string, level: number, o: { bars?: [number, number]; start?: number; goal?: number; tip?: string } = {}): Step => {
  const s = song(id)
  return {
    k: 'play', title: o.bars ? `${s.title}: first part` : s.title, tip: o.tip ?? LEVELS[level].hint, ref: { type: 'song', id, level }, bars: o.bars,
    start: o.start ?? Math.round(s.bpm * 0.6), goal: o.goal ?? Math.round(s.bpm * 0.8), skill: `song:${id}:${level}`,
  }
}
const chordStep = (chords: string[], hand: Hand, rounds: number, title?: string, tip?: string): Step => ({
  k: 'chords', title: title ?? `Change between ${chords.map(prettyChord).join(', ')}`, tip, chords, hand, rounds, skill: `changes:${chords.join('-')}:${hand}`,
})
const learnChord = (name: string, hand: Hand, body: string): Step => ({
  k: 'teach', title: `The ${prettyChord(name)} chord`, body, listen: { chord: [name] },
  visual: { type: 'keys', marks: [{ midi: -1, label: name, hand }] }, // -1: filled in from the chord name
})
const ear = (game: EarGame, title: string, rounds = 8): Step => ({ k: 'ear', title, game, rounds, skill: `ear:${game}` })
const prog = (chords: string[], hand: Hand, start: number, goal: number, title: string, repeat = 1, smooth = true): Step => ({
  k: 'play', title, tip: 'Hold each chord for four beats. Move just before the next one.', ref: { type: 'prog', chords, hand, repeat, smooth }, start, goal, skill: `loop:${chords.join('-')}:${hand}`,
})

export const RHYTHMS: { pattern: number[]; name: string; say: string }[] = [
  { pattern: [1, 1, 1, 1, 1, 1, 1, 1], name: 'Steady beats', say: 'One note on every beat: 1, 2, 3, 4.' },
  { pattern: [2, 2, 1, 1, 2], name: 'Long and short', say: 'Some notes last two beats. Keep counting inside them.' },
  { pattern: [1, 1, 2, 3, 1], name: 'Holding on', say: 'The three-beat note is easy to rush. Count it out.' },
  { pattern: [1, -1, 1, 1, -1, 1, 2], name: 'Silence counts', say: 'Rests are part of the rhythm. Feel them, don’t fill them.' },
  { pattern: [0.5, 0.5, 1, 0.5, 0.5, 1, 1, 1, 2], name: 'Eighth notes', say: 'Two notes in one beat: “1 and”.' },
  { pattern: [1.5, 0.5, 1, 1, 1.5, 0.5, 2], name: 'Long-short lilt', say: 'The dotted rhythm from Ode to Joy.' },
  { pattern: [0.5, 0.5, 1, 0.5, 0.5, 1, 1, 0.5, 0.5, 2], name: 'Pop groove', say: 'Mix of eighths and beats.' },
  { pattern: [1.5, 1.5, 1, 1.5, 1.5, 1], name: 'Three-three-two', say: 'The off-beat pulse under countless pop and Bollywood hits.' },
]
const rhythm = (i: number, bpm = 72): Step => ({ k: 'rhythm', title: RHYTHMS[i].name, tip: RHYTHMS[i].say, pattern: RHYTHMS[i].pattern, bpm, skill: `rhythm:${i}` })

export const LESSONS: Lesson[] = [
  /* ---- Day 1 ---- */
  {
    id: 'd1-keys', unit: 1, title: 'Your hands and the keys', why: 'Good habits from the first minute', mins: 6,
    steps: [
      { k: 'teach', title: 'Sit tall, stay loose', body: 'Sit so your forearms are level with the keys. Curve your fingers as if holding a tennis ball, and let your shoulders drop. If anything ever aches, stop and shake it out.', visual: { type: 'posture' } },
      { k: 'teach', title: 'Every finger has a number', body: 'Thumbs are 1, little fingers are 5, on both hands. You’ll see these numbers on the keys, so you always know which finger to use.', visual: { type: 'fingers' } },
      { k: 'teach', title: 'Finding C', body: 'Black keys come in groups of two and three. C is always the white key just to the left of a group of two.', visual: { type: 'keys', from: M('C3'), to: M('B4'), marks: [{ midi: M('C3'), label: 'C' }, { midi: M('C4'), label: 'C' }] } },
      { k: 'find', title: 'Find every C', notes: [M('C4'), M('C5'), M('C3')], rounds: 5, skill: 'keys' },
      { k: 'teach', title: 'Five neighbours', body: 'Walk up from middle C and the letters just go in order: C, D, E, F, G.', visual: { type: 'keys', from: M('C4'), to: M('B4'), marks: ['C4', 'D4', 'E4', 'F4', 'G4'].map(n => ({ midi: M(n), label: n[0] })) } },
      { k: 'find', title: 'Find these notes', notes: ['C4', 'D4', 'E4', 'F4', 'G4'].map(M), rounds: 8, skill: 'keys' },
    ],
  },
  {
    id: 'd1-five', unit: 1, title: 'Five fingers, five keys', why: 'One finger per key is the base of everything', mins: 6,
    steps: [
      { k: 'teach', title: 'Right hand in place', body: 'Rest your right thumb on middle C and let each finger sit on the next white key. Fingers stay touching the keys, even when they’re not playing.', visual: { type: 'keys', from: M('C4'), to: M('B4'), marks: ['C4', 'D4', 'E4', 'F4', 'G4'].map((n, i) => ({ midi: M(n), label: String(i + 1), hand: 'R' as Hand })) } },
      { k: 'play', title: 'Right-hand walk', tip: 'One finger per key, up and back down.', ref: { type: 'text', title: 'Right-hand walk', bpm: 80, right: '@C4 C4 D4 E4 F4 | G4 F4 E4 D4 | C4:4' }, start: 60, goal: 80, skill: 'five:R' },
      { k: 'teach', title: 'Left hand in place', body: 'The left hand mirrors it: little finger on the C below middle C, thumb on G.', visual: { type: 'keys', from: M('C3'), to: M('B3'), marks: ['C3', 'D3', 'E3', 'F3', 'G3'].map((n, i) => ({ midi: M(n), label: String(5 - i), hand: 'L' as Hand })) } },
      { k: 'play', title: 'Left-hand walk', tip: 'Start with your little finger.', ref: { type: 'text', title: 'Left-hand walk', bpm: 80, left: '@C3 C3 D3 E3 F3 | G3 F3 E3 D3 | C3:4' }, start: 60, goal: 80, skill: 'five:L' },
    ],
  },
  {
    id: 'd1-song', unit: 1, title: 'Your first tune', why: 'Real music on day one', mins: 8,
    steps: [
      { k: 'teach', title: 'Mary Had a Little Lamb', body: 'Listen first. It only uses C, D, E and G, all under your right hand.', listen: { type: 'song', id: 'mary', level: 0 } },
      songStep('mary', 0, { bars: [0, 3], start: 60, goal: 76, tip: 'Just the first half.' }),
      songStep('mary', 0, { start: 60, goal: 80, tip: 'Now the whole tune.' }),
    ],
  },
  {
    id: 'd1-ear', unit: 1, title: 'Open your ears', why: 'Hearing it is half of playing it', mins: 3,
    steps: [
      { k: 'teach', title: 'Higher or lower?', body: 'You’ll hear two notes. Say whether the second one went up or down. Keys to the right are higher.' },
      ear('highlow', 'Higher or lower?'),
    ],
  },
  {
    id: 'd1-rec', unit: 1, title: 'Day 1 snapshot', why: 'You’ll love hearing this next week', mins: 2,
    steps: [{ k: 'record', title: 'Record yourself', body: 'Play your tune once, mistakes and all. On recital day you can hear how far you’ve come.' }],
  },
  /* ---- Day 2 ---- */
  {
    id: 'd2-rhythm', unit: 2, title: 'Feel the beat', why: 'Steady time makes simple music sound good', mins: 5,
    steps: [
      { k: 'teach', title: 'Counting to four', body: 'Most music is counted in fours. A plain note lasts one beat, a longer one lasts two or more. Tap any key, or the screen, along with the pulse.' },
      rhythm(0), rhythm(1), rhythm(2),
    ],
  },
  {
    id: 'd2-scaleR', unit: 2, title: 'C scale, right hand', why: 'The thumb-under move unlocks the whole keyboard', mins: 8,
    steps: [
      { k: 'teach', title: 'Eight notes, five fingers', body: 'To keep going past E, slide your thumb under your third finger and land on F. Your hand glides along, with no bump and no elbow swing.', visual: { type: 'keys', from: M('C4'), to: M('C5'), marks: [1, 2, 3, 1, 2, 3, 4, 5].map((f, i) => ({ midi: M('C4') + [0, 2, 4, 5, 7, 9, 11, 12][i], label: String(f), hand: 'R' as Hand })) } },
      { k: 'play', title: 'Just the thumb-under', tip: 'Finger 3 on E, thumb slips under to F.', ref: { type: 'text', title: 'Thumb-under', bpm: 72, right: 'D4^2 E4^3 F4^1 E4^3 | D4^2 E4^3 F4^1 E4^3 | D4^2 E4^3 F4^1 G4^2 | F4^1:4' }, start: 54, goal: 72, skill: 'cross:R' },
      scaleStep('C', 'R', 54, 72, 'Coming down, finger 3 crosses over the thumb.'),
    ],
  },
  {
    id: 'd2-scaleL', unit: 2, title: 'C scale, left hand', why: 'Your left hand needs equal attention', mins: 6,
    steps: [
      { k: 'teach', title: 'The mirror image', body: 'The left hand starts on finger 5. After the thumb plays G, finger 3 crosses over the top to land on A.', visual: { type: 'keys', from: M('C3'), to: M('C4'), marks: [5, 4, 3, 2, 1, 3, 2, 1].map((f, i) => ({ midi: M('C3') + [0, 2, 4, 5, 7, 9, 11, 12][i], label: String(f), hand: 'L' as Hand })) } },
      { k: 'play', title: 'Just the cross-over', tip: 'Thumb on G, finger 3 over to A.', ref: { type: 'text', title: 'Cross-over', bpm: 72, left: 'F3^2 G3^1 A3^3 G3^1 | F3^2 G3^1 A3^3 G3^1 | F3^2 G3^1 A3^3 B3^2 | C4^1:4' }, start: 54, goal: 72, skill: 'cross:L' },
      { ...scaleStep('C', 'L', 54, 69), ref: { type: 'scale', id: 'C', hands: 'L' } } as Step,
    ],
  },
  {
    id: 'd2-ode', unit: 2, title: 'Ode to Joy', why: 'A famous tune that fits in one hand position', mins: 8,
    steps: [
      { k: 'teach', title: 'Listen first', body: 'Thumb on middle C, and your hand never has to move. Watch for the long-short rhythm at the end of each line.', listen: { type: 'song', id: 'ode', level: 0 } },
      songStep('ode', 0, { bars: [0, 3], start: 60, goal: 80, tip: 'The first line.' }),
      songStep('ode', 0, { start: 63, goal: 84, tip: 'Both lines.' }),
    ],
  },
  {
    id: 'd2-ear', unit: 2, title: 'Step or skip?', why: 'Melodies are made of steps and skips', mins: 3,
    steps: [
      { k: 'teach', title: 'Steps and skips', body: 'A step goes to the very next white key. A skip jumps over one or more. Steps sound smooth, skips sound like a small leap.' },
      ear('step', 'Step or skip?'),
    ],
  },
  /* ---- Day 3 ---- */
  {
    id: 'd3-chords', unit: 3, title: 'C, F and G', why: 'Three chords are enough for thousands of songs', mins: 9,
    steps: [
      { k: 'teach', title: 'A chord is notes stacked up', body: 'Play a key, skip one, play one, skip one, play one. Press all three together and let your arm’s weight do the work.', listen: { chord: ['C', 'F', 'G'] } },
      learnChord('C', 'L', 'C, E and G with fingers 5, 3 and 1.'),
      learnChord('G', 'L', 'Same shape, moved. G, B and D.'),
      chordStep(['C', 'G'], 'L', 8, undefined, 'Look at where you’re going, not where you are.'),
      learnChord('F', 'L', 'F, A and C. Same shape again.'),
      chordStep(['C', 'F', 'G'], 'L', 12),
    ],
  },
  {
    id: 'd3-right', unit: 3, title: 'Right-hand chords', why: 'The same shapes work in both hands', mins: 5,
    steps: [
      learnChord('C', 'R', 'Mirror fingers: 1, 3 and 5.'),
      chordStep(['C', 'F', 'G'], 'R', 10),
    ],
  },
  {
    id: 'd3-loop', unit: 3, title: 'Chords in time', why: 'Backing a song means changing on the beat', mins: 6,
    steps: [
      prog(['C', 'F', 'G', 'C'], 'L', 54, 76, 'Four beats each', 1, false),
      { k: 'teach', title: 'You can already accompany people', body: 'Hum Ode to Joy while your left hand plays C and G. That’s what a pianist does for a singer.' },
    ],
  },
  {
    id: 'd3-ear', unit: 3, title: 'Happy or sad?', why: 'Major and minor are the two basic moods', mins: 4,
    steps: [
      { k: 'teach', title: 'Major and minor', body: 'Lower the middle note of a chord by one key and it turns from bright to sad. Listen: C major, then C minor.', listen: { chord: ['C', 'Cm'] } },
      ear('majmin', 'Major or minor?'),
    ],
  },
  {
    id: 'd3-read', unit: 3, title: 'A peek at sheet music', why: 'Just enough to recognize what you see', mins: 5,
    steps: [
      { k: 'teach', title: 'Notes climb like stairs', body: 'Each line and space is the next white key. Middle C sits on its own little line underneath.', visual: { type: 'staff', clef: 'treble', notes: ['C4', 'D4', 'E4', 'F4', 'G4'].map(M), labels: true } },
      { k: 'read', title: 'See it, play it', clef: 'treble', notes: ['C4', 'D4', 'E4', 'F4', 'G4'].map(M), rounds: 8, skill: 'read:treble' },
    ],
  },
  /* ---- Day 4 ---- */
  {
    id: 'd4-minor', unit: 4, title: 'A minor joins in', why: 'The fourth chord completes the pop toolkit', mins: 7,
    steps: [
      learnChord('Am', 'L', 'A, C and E. All white keys, but it sounds wistful.'),
      chordStep(['C', 'Am'], 'L', 8),
      chordStep(['C', 'G', 'Am', 'F'], 'L', 14),
    ],
  },
  {
    id: 'd4-smooth', unit: 4, title: 'Move less, sound better', why: 'Pros rearrange chords so the hand barely moves', mins: 8,
    steps: [
      { k: 'teach', title: 'Same notes, new order', body: 'A chord is still G if B is at the bottom. Flipping the order is called an inversion, and it saves you from jumping around.', listen: { chord: ['C', 'G/B', 'Am', 'F/A'] }, visual: { type: 'keys', from: M('A2'), to: M('B3'), marks: [{ midi: M('B2'), label: '5', hand: 'L' }, { midi: M('D3'), label: '3', hand: 'L' }, { midi: M('G3'), label: '1', hand: 'L' }] } },
      chordStep(['C', 'G/B'], 'L', 8),
      prog(['C', 'G', 'Am', 'F'], 'L', 50, 72, 'The four-chord loop', 2),
      { k: 'teach', title: 'Now play along with real songs', body: 'Let It Be, I’m Yours and With or Without You all use this loop. Channa Mereya and Raabta use the same four chords. Find them under Songs, then “Chord sets”.' },
    ],
  },
  { id: 'd4-rhythm', unit: 4, title: 'Eighth notes', why: 'Twice as many notes, same steady beat', mins: 4, steps: [rhythm(4), rhythm(5)] },
  {
    id: 'd4-song', unit: 4, title: 'Marine Drive: the melody', why: 'Your first Bollywood-style tune', mins: 8,
    steps: [
      { k: 'teach', title: 'Listen first', body: 'Filmi melodies sing in long, leaning phrases. Let each long note ring before you move on.', listen: { type: 'song', id: 'marine', level: 0 } },
      songStep('marine', 0, { bars: [0, 7], start: 56, goal: 76 }),
      songStep('marine', 0, { start: 58, goal: 80 }),
    ],
  },
  {
    id: 'd4-ear', unit: 4, title: 'Copycat', why: 'The first step to playing songs by ear', mins: 4,
    steps: [{ k: 'teach', title: 'Hear it, play it back', body: 'I’ll play a few notes starting on middle C. Play them back. Tap to hear them again as often as you like.' }, ear('echo', 'Play it back', 6)],
  },
  /* ---- Day 5 ---- */
  {
    id: 'd5-coord', unit: 5, title: 'Two hands, one brain', why: 'Coordination clicks faster in tiny pieces', mins: 6,
    steps: [
      { k: 'teach', title: 'Mirror first', body: 'Put both thumbs in place and play the same fingers at the same time. It feels odd for five minutes, then it doesn’t.' },
      { k: 'play', title: 'Mirror hands', tip: 'Same finger numbers in both hands.', ref: { type: 'text', title: 'Mirror hands', bpm: 72, right: 'C4^1 D4^2 E4^3 F4^4 | G4^5 F4^4 E4^3 D4^2 | C4^1:4', left: 'G3^1 F3^2 E3^3 D3^4 | C3^5 D3^4 E3^3 F3^2 | G3^1:4' }, start: 50, goal: 69, skill: 'coord:mirror' },
      { k: 'play', title: 'Hold and move', tip: 'The left hand holds while the right walks.', ref: { type: 'text', title: 'Hold and move', bpm: 72, right: '@C4 C4 D4 E4 F4 | G4 F4 E4 D4 | E4 F4 G4 E4 | C4:4', left: '@C3 C3:4 | G3:4 | C3:2 G3:2 | C3:4' }, start: 50, goal: 69, skill: 'coord:hold' },
    ],
  },
  {
    id: 'd5-ode', unit: 5, title: 'Ode to Joy, both hands', why: 'Your first complete two-handed song', mins: 10,
    steps: [
      { k: 'teach', title: 'You know both halves', body: 'Your right hand already has the tune. The left adds just one note per bar.', listen: { type: 'song', id: 'ode', level: 1 } },
      songStep('ode', 1, { bars: [0, 3], start: 50, goal: 66 }),
      songStep('ode', 1, { start: 54, goal: 72 }),
    ],
  },
  { id: 'd5-scale', unit: 5, title: 'C scale, hands together', why: 'Slow and even beats fast and messy', mins: 6, steps: [
    { k: 'teach', title: 'Only third fingers line up', body: 'Both third fingers meet on E and on A. Use those as checkpoints and go slowly.' },
    scaleStep('C', 'LR', 44, 56) ] },
  { id: 'd5-ear', unit: 5, title: 'Name that chord', why: 'Recognize the chords you use most', mins: 4, steps: [ear('chord', 'Which chord?')] },
  /* ---- Day 6 ---- */
  {
    id: 'd6-g', unit: 6, title: 'G major scale', why: 'Your first black key', mins: 6,
    steps: [
      { k: 'teach', title: 'Same fingers, one black key', body: 'Everything is the same as C major except F becomes F♯. Reach in towards the black keys as you get near it.', listen: { type: 'scale', id: 'G', hands: 'R' } },
      scaleStep('G', 'R', 54, 72), scaleStep('G', 'L', 54, 69),
    ],
  },
  {
    id: 'd6-f', unit: 6, title: 'F major scale', why: 'The one with the odd fingering', mins: 5,
    steps: [
      { k: 'teach', title: 'Cross after four', body: 'In F, the right hand plays 1-2-3-4 before the thumb goes under, so your fourth finger lands on B♭.', visual: { type: 'keys', from: M('F4'), to: M('F5'), marks: [1, 2, 3, 4, 1, 2, 3, 4].map((f, i) => ({ midi: M('F4') + [0, 2, 4, 5, 7, 9, 11, 12][i], label: String(f), hand: 'R' as Hand })) } },
      scaleStep('F', 'R', 50, 69),
    ],
  },
  {
    id: 'd6-marine', unit: 6, title: 'Marine Drive, full chords', why: 'Melody plus chords is the full sound', mins: 10,
    steps: [
      songStep('marine', 1, { start: 54, goal: 68, tip: 'Warm up with single bass notes.' }),
      { k: 'teach', title: 'Now whole chords', body: 'Swap each bass note for its full chord. If your keyboard has a pedal, press it just after each chord and lift it on the next.', listen: { type: 'song', id: 'marine', level: 2 } },
      songStep('marine', 2, { bars: [0, 7], start: 46, goal: 60 }),
    ],
  },
  { id: 'd6-pop', unit: 6, title: 'Neon Skyline: the melody', why: 'Pop lives on the off-beats', mins: 7, steps: [
    rhythm(6), songStep('skyline', 0, { bars: [0, 7], start: 54, goal: 76 }) ] },
  {
    id: 'd6-ear', unit: 6, title: 'Measuring gaps', why: 'Intervals help you work out tunes by ear', mins: 4,
    steps: [{ k: 'teach', title: 'How far apart?', body: 'The gap between two notes is an interval. A fifth sounds open, like the start of Twinkle, Twinkle. An octave sounds like the same note, higher.' }, ear('interval', 'How far apart?')],
  },
  /* ---- Day 7 ---- */
  { id: 'd7-polish', unit: 7, title: 'Polish the hard parts', why: 'A last tidy-up before you perform', mins: 8, steps: [
    prog(['C', 'G', 'Am', 'F'], 'L', 60, 84, 'The four-chord loop', 2), songStep('ode', 2, { start: 54, goal: 72, tip: 'Full chords this time.' }) ] },
  {
    id: 'd7-recital', unit: 7, title: 'Your recital', why: 'Show yourself what a week can do', mins: 12,
    steps: [
      { k: 'teach', title: 'Perform, don’t practice', body: 'Three songs, one take each. If you slip, keep going: listeners remember the flow, not the slip.' },
      songStep('ode', 1, { start: 72, goal: 72, tip: 'Performance one.' }),
      { k: 'record', title: 'Record Ode to Joy', body: 'Both hands. Take a breath, then play.' },
      { k: 'record', title: 'Record Marine Drive', body: 'Melody with bass notes or chords, whichever feels better.' },
      { k: 'record', title: 'Record anything you like', body: 'The four-chord loop, a scale, or a tune you worked out yourself.' },
      { k: 'teach', title: 'You play the piano now', body: 'Compare today with your Day 1 recording under Progress. From here on, new keys, richer chords and bigger songs open up as you’re ready for them.' },
    ],
  },
  /* ---- After week one ---- */
  { id: 'u8-chords', unit: 8, title: 'Em and D', why: 'Kabira uses G, Em, C and D', mins: 8, steps: [
    learnChord('Em', 'L', 'E, G and B. All white.'), learnChord('D', 'L', 'D, F♯ and A. Finger 3 reaches up to the black key.'),
    chordStep(['G', 'Em', 'C', 'D'], 'L', 14), prog(['G', 'Em', 'C', 'D'], 'L', 54, 76, 'The loop in G', 2) ] },
  { id: 'u8-scale', unit: 8, title: 'D major scale', why: 'Two black keys, same fingers', mins: 5, steps: [scaleStep('D', 'R', 54, 72), scaleStep('D', 'L', 54, 69)] },
  { id: 'u8-song', unit: 8, title: 'Jingle Bells', why: 'Quick repeated notes with both hands', mins: 8, steps: [songStep('jingle', 0), songStep('jingle', 1)] },
  { id: 'u9-harm', unit: 9, title: 'A harmonic minor', why: 'That wide gap is the filmi sound', mins: 7, steps: [
    { k: 'teach', title: 'One raised note', body: 'Take A minor and raise G to G♯. The jump from F to G♯ is what gives so many Hindi film songs their ache.', listen: { type: 'scale', id: 'AmH', hands: 'R' } },
    scaleStep('Am', 'R', 58, 76), scaleStep('AmH', 'R', 50, 69), scaleStep('AmH', 'L', 50, 66) ] },
  { id: 'u9-chords', unit: 9, title: 'Dm and E', why: 'The chords that belong with that scale', mins: 7, steps: [
    learnChord('Dm', 'L', 'D, F and A. All white.'), learnChord('E', 'L', 'E, G♯ and B. It pulls you back to A minor.'), chordStep(['Am', 'Dm', 'E'], 'L', 12) ] },
  { id: 'u9-song', unit: 9, title: 'Monsoon Evening', why: 'A slow ballad to play with feeling', mins: 10, steps: [
    { k: 'teach', title: 'Listen first', body: 'Right thumb on the A above middle C. Lean into the long notes and let the short ones be light.', listen: { type: 'song', id: 'monsoon', level: 1 } }, songStep('monsoon', 0), songStep('monsoon', 1) ] },
  { id: 'u10-broken', unit: 10, title: 'Rolling chords', why: 'The left hand becomes a gentle engine', mins: 8, steps: [
    { k: 'teach', title: 'Bottom, middle, top, middle', body: 'Same chord shapes, one note at a time. Keep your hand in the chord position and let it rock.', listen: { type: 'song', id: 'ode', level: 3 } },
    { k: 'play', title: 'Rolling four chords', tip: 'Fingers stay over the chord.', ref: { type: 'text', title: 'Rolling', bpm: 84, left: 'C3^5 E3^3 G3^1 E3^3 | B2^5 D3^3 G3^1 D3^3 | A2^5 C3^3 E3^1 C3^3 | A2^5 C3^3 F3^1 C3^3 | C3^5:4' }, start: 60, goal: 88, skill: 'rolling:L' },
    songStep('ode', 3) ] },
  { id: 'u10-song', unit: 10, title: 'Amazing Grace', why: 'Three beats in a bar', mins: 10, steps: [songStep('grace', 0), songStep('grace', 1), songStep('grace', 3)] },
  { id: 'u11-arp', unit: 11, title: 'Arpeggios', why: 'Chords spread across the keys', mins: 7, steps: ['C', 'G', 'Am'].map((c): Step => ({ k: 'play', title: `${c} arpeggio, right hand`, tip: 'Fingers 1-2-3-5. Open the hand, don’t reach.', ref: { type: 'arp', chord: c, hand: 'R' }, start: 58, goal: 80, skill: `arp:${c}:R` })) },
  { id: 'u11-inv', unit: 11, title: 'Right-hand inversions', why: 'Three ways to play every chord', mins: 7, steps: [
    { k: 'teach', title: 'Root, first, second', body: 'C has three shapes: C at the bottom, E at the bottom, or G at the bottom. Learn how each feels.', listen: { chord: ['C', 'C/E', 'C/G'] } },
    chordStep(['C', 'C/E', 'C/G'], 'R', 12), chordStep(['C', 'F/C', 'G/B'], 'R', 12) ] },
  { id: 'u11-song', unit: 11, title: 'Coffee at Midnight', why: 'A pop ballad with a hand shift', mins: 10, steps: [songStep('coffee', 0), songStep('coffee', 1), songStep('coffee', 2)] },
  { id: 'u12-7', unit: 12, title: 'Seventh chords', why: 'One extra note, much more color', mins: 9, steps: [
    { k: 'teach', title: 'Add one more', body: 'Stack one more note on top of a chord. Major sevenths sound dreamy, minor sevenths mellow, and plain sevenths want to move on.', listen: { chord: ['Cmaj7', 'Am7', 'Dm7', 'G7'] } },
    learnChord('G7', 'L', 'G, B, D and F.'), chordStep(['C', 'G7'], 'L', 8), chordStep(['Cmaj7', 'Am7', 'Dm7', 'G7'], 'L', 14) ] },
  { id: 'u12-song', unit: 12, title: 'Canon', why: 'The chord pattern pop borrowed', mins: 10, steps: [songStep('canon', 0), songStep('canon', 1), songStep('canon', 2)] },
  { id: 'u13-sus', unit: 13, title: 'Sus and add9', why: 'The shimmer in modern pop', mins: 8, steps: [
    { k: 'teach', title: 'Hang, then resolve', body: 'In a sus chord the middle note moves up or down and hangs there, waiting to come home.', listen: { chord: ['Csus4', 'C', 'Csus2', 'C'] } },
    chordStep(['C', 'Csus4', 'Csus2'], 'R', 12), chordStep(['Cadd9', 'G', 'Am', 'F'], 'R', 12) ] },
  { id: 'u13-bm', unit: 13, title: 'Bm and the Tum Hi Ho chords', why: 'Em, Am, D, Bm and C', mins: 9, steps: [
    learnChord('Bm', 'L', 'B, D and F♯.'), chordStep(['Em', 'Bm'], 'L', 8), chordStep(['Em', 'Am', 'D', 'Bm', 'C'], 'L', 16) ] },
  { id: 'u14-ht', unit: 14, title: 'Hands-together scales', why: 'Fluency in every key you know', mins: 9, steps: [scaleStep('C', 'LR', 56, 80), scaleStep('G', 'LR', 50, 69), scaleStep('Am', 'LR', 50, 69)] },
  { id: 'u14-new', unit: 14, title: 'A and E major', why: 'More black keys, same fingers', mins: 7, steps: [scaleStep('A', 'R', 54, 72), scaleStep('E', 'R', 54, 72)] },
  { id: 'u15-mehfil', unit: 15, title: 'Mehfil', why: 'Drama, G♯s and quick turns', mins: 12, steps: [songStep('mehfil', 0), songStep('mehfil', 1), songStep('mehfil', 2)] },
  { id: 'u15-elise', unit: 15, title: 'Für Elise', why: 'The piece everyone wants to play', mins: 12, steps: [songStep('elise', 0, { start: 50, goal: 80 }), songStep('elise', 3, { start: 46, goal: 76, tip: 'The hands take turns more than they overlap.' })] },
]

export const lesson = (id: string) => LESSONS.find(l => l.id === id)

/* ---------- skills ---------- */

export type Category = 'Scales' | 'Chords' | 'Songs' | 'Ear' | 'Rhythm' | 'Reading' | 'Basics'
export const CATEGORIES: Category[] = ['Basics', 'Scales', 'Chords', 'Songs', 'Ear', 'Rhythm', 'Reading']

export const EAR_NAMES: Record<EarGame, string> = {
  highlow: 'Higher or lower', step: 'Step or skip', majmin: 'Major or minor', interval: 'Intervals', chord: 'Naming chords', echo: 'Playing back by ear',
}
const handName = (h: string) => (h === 'R' ? 'right hand' : h === 'L' ? 'left hand' : 'both hands')

export function skillInfo(id: string): { name: string; cat: Category } {
  const [kind, a, b] = id.split(':')
  switch (kind) {
    case 'scale': return { name: `${SCALES[a].name}, ${handName(b)}`, cat: 'Scales' }
    case 'arp': return { name: `${a} arpeggio`, cat: 'Scales' }
    case 'cross': return { name: `Thumb crossing, ${handName(a)}`, cat: 'Scales' }
    case 'changes': return { name: `${prettyChord(a.replace(/-/g, ' · '))}, ${handName(b)}`, cat: 'Chords' }
    case 'loop': return { name: `${prettyChord(a.replace(/-/g, ' · '))} in time`, cat: 'Chords' }
    case 'rolling': return { name: 'Rolling left hand', cat: 'Chords' }
    case 'song': return { name: `${SONGS.find(s => s.id === a)?.title ?? 'My song'}, ${LEVELS[+b]?.name.toLowerCase() ?? 'full'}`, cat: 'Songs' }
    case 'ear': return { name: EAR_NAMES[a as EarGame], cat: 'Ear' }
    case 'rhythm': return { name: RHYTHMS[+a]?.name ?? 'Rhythm', cat: 'Rhythm' }
    case 'read': return { name: a === 'bass' ? 'Bass clef' : 'Treble clef', cat: 'Reading' }
    case 'five': return { name: `Five-finger walk, ${handName(a)}`, cat: 'Basics' }
    case 'coord': return { name: a === 'mirror' ? 'Mirror hands' : 'Hold and move', cat: 'Basics' }
    default: return { name: 'Finding the keys', cat: 'Basics' }
  }
}

const findStep = (skill: string): Step | undefined => {
  let found: Step | undefined
  for (const l of LESSONS) for (const s of l.steps) if ('skill' in s && s.skill === skill && !(s.k === 'play' && s.bars)) found = s
  return found
}

/** A fresh exercise for a skill he already has, pitched just above where he is now. */
export function drill(skill: string, state: Pick<State, 'skills'>): Step | null {
  const st = state.skills[skill]
  const [kind, a, b] = skill.split(':')
  const base = findStep(skill)
  if (kind === 'song') {
    const s = SONGS.find(x => x.id === a)
    if (!s) return null
    const full = songStep(a, +b)
    if (full.k !== 'play') return null
    const cur = st?.bpm || full.start
    return { ...full, start: Math.min(s.bpm, Math.max(40, Math.round(cur * 0.9))), goal: Math.min(Math.round(s.bpm * 1.1), Math.max(full.goal, Math.round(cur * 1.1))) }
  }
  if (kind === 'scale' && SCALES[a]) {
    const cur = st?.bpm || 56
    return scaleStep(a, b as 'R', Math.max(44, Math.round(cur * 0.9)), Math.min(160, cur + 8))
  }
  if (kind === 'changes') return chordStep(a.split('-'), b as Hand, 12)
  if (kind === 'ear') return ear(a as EarGame, EAR_NAMES[a as EarGame], 8)
  if (kind === 'keys') return { k: 'find', title: 'Find these notes', notes: [60, 62, 64, 65, 67, 69, 71, 72, 57, 55, 53, 48], rounds: 8, skill }
  if (kind === 'read') return { k: 'read', title: 'See it, play it', clef: a as 'treble', notes: (st?.score ?? 0) > 0.85 ? [60, 62, 64, 65, 67, 69, 71, 72] : [60, 62, 64, 65, 67], rounds: 8, skill }
  if (base?.k === 'play') {
    const cur = st?.bpm || base.start
    return { ...base, start: Math.max(40, Math.round(cur * 0.9)), goal: Math.min(140, Math.max(base.goal, cur + 6)) }
  }
  return base ?? null
}
