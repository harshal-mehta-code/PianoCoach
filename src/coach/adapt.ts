/** The coaching rules: pure functions, no UI and no audio. */
import type { Hands, PairStat, RunResult, SkillState } from './types.ts'

const DAY = 86400000
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/* ---------- judging one run ---------- */

const median = (a: number[]) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

export function accuracy(r: RunResult): number {
  if (!r.total) return 0
  return clamp((r.hits - r.wrong * 0.4) / r.total, 0, 1)
}

/** 1 = locked to the beat, 0 = about a third of a beat adrift on average. */
export function timing(r: RunResult): number {
  if (r.mode === 'wait' || r.offsets.length < 3) return 1
  const beat = 60 / r.bpm
  const drift = r.offsets.reduce((s, o) => s + Math.abs(o), 0) / r.offsets.length
  return clamp(1 - (drift - 0.03) / (beat * 0.33), 0, 1)
}

export function quality(r: RunResult): number {
  return r.mode === 'wait' ? accuracy(r) : accuracy(r) * (0.75 + 0.25 * timing(r))
}

/** The bar that is clearly worse than the rest, if there is one. */
export function weakBar(r: RunResult): number | null {
  if (r.bars.length < 3) return null
  const loss = r.bars.map(b => ({ bar: b.bar, x: b.total ? (b.total - b.hits + b.wrong * 0.4) / b.total : 0, n: b.total - b.hits + b.wrong }))
  const avg = loss.reduce((s, b) => s + b.x, 0) / loss.length
  const worst = loss.reduce((a, b) => (b.x > a.x ? b : a))
  return worst.n >= 1 && worst.x > 0.24 && worst.x > avg * 1.8 ? worst.bar : null
}

/* ---------- what to do next inside an exercise ---------- */

export interface Plan {
  mode: 'wait' | 'tempo'
  bpm: number
  bars: [number, number] | null // null = the whole exercise
  hands: Hands
}

export interface Coach {
  start: number
  goal: number
  hands: Hands
  bars: number
  plan: Plan
  attempts: number
  fails: number // in a row at the current setting
  bestBpm: number // fastest clean full run
  bestQ: number
  lastFull: number
}

export function newCoach(o: { start: number; goal: number; hands: Hands; bars: number; known?: boolean }): Coach {
  return {
    start: o.start, goal: Math.max(o.start, o.goal), hands: o.hands, bars: o.bars,
    plan: { mode: o.known ? 'tempo' : 'wait', bpm: o.start, bars: null, hands: o.hands },
    attempts: 0, fails: 0, bestBpm: 0, bestQ: 0, lastFull: 0,
  }
}

export interface Advice {
  coach: Coach
  done: boolean
  title: string
  note: string
}

/** Long pieces get fewer goes, so one exercise never eats the whole session. */
const maxAttempts = (bars: number) => (bars > 8 ? 5 : 7)
const CLEAN = 0.85
const SHAKY = 0.68

function timingNote(r: RunResult): string {
  if (r.mode === 'wait' || r.offsets.length < 4) return ''
  const m = median(r.offsets)
  const beat = 60 / r.bpm
  if (m > beat * 0.12) return 'You were a little behind the beat. Get your fingers ready early.'
  if (m < -beat * 0.12) return 'You were a little ahead of the beat. Wait for the line.'
  return ''
}

/** Decide the next attempt from how the last one went. */
export function advise(c: Coach, r: RunResult): Advice {
  const q = quality(r)
  const p = c.plan
  const full = !p.bars && p.hands === c.hands
  const n: Coach = { ...c, attempts: c.attempts + 1, plan: { ...p } }
  const weak = weakBar(r)
  if (full) {
    n.lastFull = q
    if (r.mode === 'tempo') {
      n.bestQ = Math.max(c.bestQ, q)
      if (q >= CLEAN) n.bestBpm = Math.max(c.bestBpm, p.bpm)
    }
  }
  const go = (plan: Partial<Plan>, title: string, note: string, fails = 0): Advice => {
    n.plan = { ...p, ...plan }
    n.fails = fails
    return { coach: n, done: false, title, note }
  }
  const finish = (title: string, note: string): Advice => ({ coach: { ...n, fails: 0 }, done: true, title, note })

  if (n.attempts >= maxAttempts(c.bars)) {
    return n.bestBpm > 0
      ? finish('That’s solid work', `Clean at ${n.bestBpm} bpm. We’ll push the speed next time.`)
      : finish('Good place to stop', 'This one needs a night’s sleep. It’ll come back in your next warm-up.')
  }

  // --- learning the notes, no clock ---
  if (p.mode === 'wait') {
    if (q >= 0.8 || c.fails >= 1) {
      if (p.bars) return go({ mode: 'tempo', bpm: Math.max(40, Math.round(c.start * 0.85)) }, 'You’ve got the notes', 'Same spot, now slowly in time.')
      return go({ mode: 'tempo', bpm: q >= 0.8 ? c.start : Math.max(40, Math.round(c.start * 0.85)) }, q >= 0.8 ? 'You know the notes' : 'Getting there', 'Now play it in time. The notes will fall towards the keys.')
    }
    return go({}, 'Once more, no rush', 'Look at the finger number before you press each key.', c.fails + 1)
  }

  // --- zoomed in on one spot, or on one hand ---
  if (!full) {
    if (q >= CLEAN || (q >= SHAKY && c.fails >= 1)) {
      const bpm = n.bestBpm || Math.max(40, Math.round(c.start * (c.lastFull < SHAKY ? 0.85 : 1)))
      return go({ bars: null, hands: c.hands, bpm }, p.bars ? 'Fixed it' : 'That hand is ready', 'Now put it back into the whole thing.')
    }
    if (c.fails >= 2) return go({ bars: null, hands: c.hands, bpm: Math.max(40, Math.round(c.start * 0.8)) }, 'Better', 'Back to the whole thing, nice and slow.')
    return go({ bpm: Math.max(40, Math.round(p.bpm * 0.85)) }, 'Slower', 'Slow is how your fingers learn it. Same spot again.', c.fails + 1)
  }

  // --- the whole thing, in time ---
  if (q >= CLEAN) {
    if (p.bpm >= c.goal) return finish(q >= 0.95 ? 'Beautiful' : 'Nailed it', timingNote(r) || `Clean at ${p.bpm} bpm.`)
    const up = Math.min(c.goal, Math.max(p.bpm + 4, Math.round(p.bpm * 1.15)))
    return go({ bpm: up }, 'Clean!', `Let’s try a little faster: ${up} bpm.`)
  }
  if (q >= SHAKY) {
    if (weak !== null) {
      const a = Math.max(0, weak - (weak > 0 ? 1 : 0))
      return go({ bars: [a, weak], bpm: Math.max(40, Math.round(p.bpm * 0.85)) }, 'Almost', `Bar ${weak + 1} is the tricky one. Let’s loop just that part.`)
    }
    if (c.fails >= 1) return go({ bpm: Math.max(40, Math.round(p.bpm * 0.88)) }, 'Close', timingNote(r) || 'A touch slower will make it click.')
    return go({}, 'Close', timingNote(r) || 'Same speed, one more time.', c.fails + 1)
  }
  if (c.hands === 'LR' && c.fails === 0) {
    const R = r.hands.R.total ? r.hands.R.hits / r.hands.R.total : 1
    const L = r.hands.L.total ? r.hands.L.hits / r.hands.L.total : 1
    const h: Hands = L <= R ? 'L' : 'R'
    return go({ hands: h, bpm: Math.max(40, Math.round(p.bpm * 0.9)) }, 'One hand at a time', `Let’s settle your ${h === 'L' ? 'left' : 'right'} hand first.`, 1)
  }
  if (weak !== null) {
    return go({ mode: 'wait', bars: [Math.max(0, weak - (weak > 0 ? 1 : 0)), weak] }, 'Let’s zoom in', `Bar ${weak + 1} needs a closer look. Take your time.`)
  }
  if (c.fails >= 1) return go({ mode: 'wait', bpm: Math.max(40, Math.round(p.bpm * 0.8)) }, 'Back to basics', 'No clock this time. Just find each note.', 1)
  return go({ bpm: Math.max(40, Math.round(p.bpm * 0.8)) }, 'Let’s slow it down', 'Accuracy first. Speed comes on its own.', c.fails + 1)
}

/* ---------- long-term memory of each skill ---------- */

export function updateSkill(s: SkillState | undefined, q: number, now: number, bpm?: number): SkillState {
  const old = s ?? { score: q, bpm: 0, last: 0, stability: 0.8, reps: 0, hist: [] }
  const gapDays = old.last ? (now - old.last) / DAY : 0
  // practicing twice in one sitting shouldn't push a skill weeks away
  const spaced = !old.last || gapDays > 0.4
  let stability = old.stability
  if (q >= 0.85) stability = spaced ? Math.min(45, Math.max(1, stability) * (old.last ? 2.2 : 1)) : stability
  else if (q >= 0.65) stability = Math.max(0.8, spaced ? stability * 1.2 : stability)
  else stability = 0.5
  return {
    score: s ? old.score * 0.6 + q * 0.4 : q,
    bpm: q >= 0.8 && bpm ? Math.max(old.bpm, bpm) : old.bpm,
    last: now, stability, reps: old.reps + 1,
    hist: [...old.hist, { at: now, q: Math.round(q * 100) / 100, ...(bpm ? { bpm } : {}) }].slice(-40),
  }
}

/** >= 1 means it is time to review. */
export function dueness(s: SkillState, now: number): number {
  return (now - s.last) / DAY / (s.stability * 0.8)
}

/** What he can probably still do today, allowing for forgetting. */
export function strength(s: SkillState | undefined, now: number): number {
  if (!s) return 0
  return s.score * Math.pow(0.9, Math.max(0, dueness(s, now) - 1))
}

export function updatePair(p: PairStat | undefined, secs: number, now: number): PairStat {
  const x = clamp(secs, 0.2, 12)
  return p ? { secs: p.secs * 0.65 + x * 0.35, n: p.n + 1, last: now } : { secs: x, n: 1, last: now }
}

/** The chord change that is holding things up most. */
export function slowestPair(pairs: Record<string, PairStat>, limit = 2.6): string | null {
  let worst: string | null = null
  let w = limit
  for (const [k, p] of Object.entries(pairs)) if (p.n >= 2 && p.secs > w) { w = p.secs; worst = k }
  return worst
}

/** Picks the next chord to ask for, leaning towards slow or little-practiced changes. */
export function nextChord(cur: string | null, list: string[], hand: string, pairs: Record<string, PairStat>, rnd = Math.random): string {
  const options = list.filter(c => c !== cur)
  if (!cur) return options[0]
  const weights = options.map(o => {
    const p = pairs[`${cur}>${o}:${hand}`]
    return p ? clamp(p.secs, 0.8, 6) : 3
  })
  let x = rnd() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < options.length; i++) if ((x -= weights[i]) <= 0) return options[i]
  return options[options.length - 1]
}
