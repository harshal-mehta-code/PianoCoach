import type { Hand } from '../music/theory.ts'

export type Hands = 'R' | 'L' | 'LR'

export type ScoreRef =
  | { type: 'song'; id: string; level: number }
  | { type: 'scale'; id: string; hands: Hands }
  | { type: 'arp'; chord: string; hand: Hand }
  | { type: 'prog'; chords: string[]; hand: Hand; smooth?: boolean; repeat?: number }
  | { type: 'text'; title: string; right?: string; left?: string; beats?: number; bpm: number }
  | { type: 'import'; id: string }

export type EarGame = 'highlow' | 'step' | 'majmin' | 'interval' | 'chord' | 'echo'

export type Visual =
  | { type: 'fingers' }
  | { type: 'posture' }
  | { type: 'keys'; marks: { midi: number; label?: string; hand?: Hand }[]; from?: number; to?: number }
  | { type: 'staff'; clef: 'treble' | 'bass'; notes: number[]; labels?: boolean }

export type Step =
  | { k: 'teach'; title: string; body: string; visual?: Visual; listen?: ScoreRef | { chord: string[] } }
  | { k: 'find'; title: string; notes: number[]; rounds: number; skill: string }
  | { k: 'play'; title: string; tip?: string; ref: ScoreRef; bars?: [number, number]; hands?: Hands; start: number; goal: number; skill: string }
  | { k: 'chords'; title: string; tip?: string; chords: string[]; hand: Hand; rounds: number; skill: string }
  | { k: 'ear'; title: string; game: EarGame; rounds: number; skill: string }
  | { k: 'rhythm'; title: string; tip?: string; pattern: number[]; bpm: number; skill: string }
  | { k: 'read'; title: string; clef: 'treble' | 'bass'; notes: number[]; rounds: number; skill: string }
  | { k: 'record'; title: string; body: string }

export interface Block {
  id: string
  kind: 'lesson' | 'warmup' | 'fix' | 'ear' | 'song'
  title: string
  why: string
  mins: number
  steps: Step[]
}

export interface SkillState {
  score: number // 0..1, moving average
  bpm: number // fastest tempo played cleanly
  last: number // ms
  stability: number // days until it should come back
  reps: number
  hist: { at: number; q: number; bpm?: number }[]
}

export interface PairStat { secs: number; n: number; last: number }

/** What one run through some music tells us. */
export interface RunResult {
  mode: 'wait' | 'tempo'
  bpm: number
  total: number
  hits: number
  wrong: number
  offsets: number[] // seconds, + is late
  bars: { bar: number; total: number; hits: number; wrong: number }[]
  hands: { R: { total: number; hits: number }; L: { total: number; hits: number } }
  seconds: number
}

export interface Imported {
  id: string
  title: string
  beats: number
  bpm: number
  notes: [t: number, d: number, midi: number, hand: 0 | 1][]
}

export interface State {
  v: 1
  name: string
  onboarded: boolean
  taste: 'Bollywood style' | 'Pop style' | 'both'
  minutes: number
  settings: { mic: boolean; noteNames: boolean; tick: boolean; latency: number }
  skills: Record<string, SkillState>
  pairs: Record<string, PairStat>
  lessons: Record<string, number> // id -> ms completed
  days: Record<string, number> // yyyy-mm-dd -> seconds practiced
  session: { date: string; ids: string[]; done: string[] } | null
  songLevel: Record<string, number>
  imports: Imported[]
}
