/** Builds today's practice from what he knows, what's fading, what's weak, and what's next. */
import { LEVELS, SONGS, song } from '../music/songs.ts'
import { prettyChord } from '../music/theory.ts'
import { dueness, slowestPair, strength } from './adapt.ts'
import { drill, lesson, LESSONS, skillInfo, UNITS } from './curriculum.ts'
import type { Block, State } from './types.ts'

export const dayKey = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function streak(days: Record<string, number>, now: number): number {
  let n = 0
  const d = new Date(now)
  d.setHours(12, 0, 0, 0)
  if (!days[dayKey(d.getTime())]) d.setDate(d.getDate() - 1)
  while (days[dayKey(d.getTime())]) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export const nextLesson = (s: State) => LESSONS.find(l => !s.lessons[l.id])
export const currentUnit = (s: State) => UNITS[(nextLesson(s)?.unit ?? UNITS.length) - 1]

/** The song and arrangement that is the best next stretch. */
export function pickSong(s: State): { id: string; level: number } | null {
  const lead = (id: string) => {
    for (let l = 0; l < LEVELS.length; l++) if ((s.skills[`song:${id}:${l}`]?.score ?? 0) < 0.82) return l
    return -1
  }
  const started = SONGS.filter(x => LEVELS.some((_, l) => s.skills[`song:${x.id}:${l}`]))
  const unit = nextLesson(s)?.unit ?? 99
  const cap = unit <= 4 ? 0 : unit <= 5 ? 1 : unit <= 9 ? 2 : 3
  const cands = started.map(x => ({ id: x.id, level: lead(x.id) })).filter(x => x.level >= 0 && x.level <= cap)
  if (cands.length) {
    // the one he touched least recently keeps things fresh
    const last = (id: string) => Math.max(...LEVELS.map((_, l) => s.skills[`song:${id}:${l}`]?.last ?? 0))
    return cands.sort((a, b) => last(a.id) - last(b.id))[0]
  }
  const maxLevel = unit <= 3 ? 1 : unit <= 6 ? 2 : unit <= 10 ? 3 : 5
  const fresh = SONGS.filter(x => !started.includes(x) && x.level <= maxLevel)
    .sort((a, b) => (s.taste !== 'both' && a.style === s.taste ? -1 : 0) - (s.taste !== 'both' && b.style === s.taste ? -1 : 0) || a.level - b.level)
  return fresh.length ? { id: fresh[0].id, level: 0 } : null
}

export function resolve(id: string, s: State): Block | null {
  const [kind, ...rest] = id.split('/')
  const arg = rest.join('/')
  if (kind === 'lesson') {
    const l = lesson(arg)
    return l ? { id, kind: 'lesson', title: l.title, why: l.why, mins: l.mins, steps: l.steps } : null
  }
  if (kind === 'warmup' || kind === 'ear') {
    const step = drill(arg, s)
    if (!step) return null
    const weak = (s.skills[arg]?.score ?? 1) < 0.6
    return {
      id, kind, title: skillInfo(arg).name, mins: kind === 'ear' ? 3 : 4, steps: [step],
      why: kind === 'ear' ? 'Keep your ears sharp' : weak ? 'This was hard last time. Let’s settle it.' : 'Due for a refresh so it sticks',
    }
  }
  if (kind === 'fix') {
    const [pair, hand] = arg.split(':')
    const [a, b] = pair.split('>')
    return {
      id, kind: 'fix', title: `${prettyChord(a)} to ${prettyChord(b)}`, why: 'Your slowest chord change right now', mins: 2,
      steps: [{ k: 'chords', title: `Speed up ${prettyChord(a)} to ${prettyChord(b)}`, tip: 'Find the note both chords share, or the finger that moves least.', chords: [a, b], hand: hand as 'L', rounds: 12, skill: `changes:${a}-${b}:${hand}` }],
    }
  }
  if (kind === 'song') {
    const [sid, lv] = arg.split(':')
    const step = drill(`song:${sid}:${lv}`, s)
    if (!step) return null
    return { id, kind: 'song', title: song(sid).title, why: LEVELS[+lv].hint, mins: 6, steps: [step] }
  }
  return null
}

export function buildSession(s: State, now: number, exclude: string[] = []): string[] {
  const ids: string[] = []
  let left = s.minutes
  const add = (id: string) => {
    if (ids.includes(id) || exclude.includes(id)) return false
    const b = resolve(id, s)
    if (!b) return false
    ids.push(id)
    left -= b.mins
    return true
  }
  const ranked = Object.entries(s.skills)
    .map(([id, st]) => ({ id, st, due: dueness(st, now), strong: strength(st, now), cat: skillInfo(id).cat }))
    .filter(x => x.due >= 1)
    .sort((a, b) => a.strong - b.strong || b.due - a.due)

  // 1. warm up on whatever is weakest or fading (at most a quarter of the time)
  let warm = 0
  for (const cats of [['Scales', 'Basics'], ['Chords', 'Rhythm', 'Reading']]) {
    const x = ranked.find(r => cats.includes(r.cat) && !(r.id === 'keys' && r.strong > 0.85))
    if (x && warm < s.minutes / 4 && add(`warmup/${x.id}`)) warm += 4
  }
  // 2. one targeted fix
  const pair = slowestPair(s.pairs)
  if (pair) add(`fix/${pair}`)

  // 3. new material, unless too much of the recent material is still shaky
  const recent = Object.values(s.skills).filter(x => now - x.last < 4 * 86400000)
  const shaky = recent.filter(x => x.score < 0.55).length
  const roomForNew = shaky >= 3 && recent.length < 40 ? Math.max(8, s.minutes * 0.35) : s.minutes
  let fresh = 0
  let hasSong = false
  let hasEar = false
  for (const l of LESSONS) {
    if (s.lessons[l.id] || exclude.includes(`lesson/${l.id}`)) continue
    if (ids.length && (left < l.mins * 0.6 || fresh + l.mins > roomForNew + 4)) break
    if (!add(`lesson/${l.id}`)) continue
    fresh += l.mins
    if (l.steps.some(x => x.k === 'play' && x.ref.type === 'song')) hasSong = true
    if (l.steps.some(x => x.k === 'ear')) hasEar = true
  }
  // 4. ears
  if (!hasEar && left >= 2) {
    const e = Object.entries(s.skills).filter(([id]) => id.startsWith('ear:')).sort((a, b) => strength(a[1], now) - strength(b[1], now))[0]
    if (e) add(`ear/${e[0]}`)
  }
  // 5. always end on music
  if (!hasSong || left >= 5) {
    const p = pickSong(s)
    if (p) add(`song/${p.id}:${p.level}`)
  }
  // 6. if everything is learned, fill up with more review
  for (const r of ranked) if (left >= 4 && r.cat !== 'Songs' && r.cat !== 'Ear') add(`warmup/${r.id}`)
  return ids
}
