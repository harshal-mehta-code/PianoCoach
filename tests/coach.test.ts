import { describe, expect, it } from 'vitest'
import { accuracy, advise, dueness, newCoach, nextChord, quality, slowestPair, updatePair, updateSkill, weakBar } from '../src/coach/adapt'
import { drill, LESSONS, skillInfo, UNITS } from '../src/coach/curriculum'
import { buildSession, dayKey, resolve, streak } from '../src/coach/session'
import { fresh } from '../src/coach/store'
import type { RunResult, State } from '../src/coach/types'

const DAY = 86400000
const run = (frac: number, o: Partial<RunResult> = {}): RunResult => ({
  mode: 'tempo', bpm: 60, total: 20, hits: Math.round(20 * frac), wrong: 0, offsets: Array(10).fill(0.02),
  bars: [0, 1, 2, 3, 4].map(bar => ({ bar, total: 4, hits: Math.round(4 * frac), wrong: 0 })),
  hands: { R: { total: 10, hits: 10 * frac }, L: { total: 10, hits: 10 * frac } }, seconds: 20, ...o,
})

describe('inside an exercise', () => {
  it('learns notes, then plays in time, then speeds up to the goal and stops', () => {
    let c = newCoach({ start: 60, goal: 80, hands: 'R', bars: 4 })
    expect(c.plan.mode).toBe('wait')
    let a = advise(c, run(1, { mode: 'wait' }))
    expect(a.coach.plan).toMatchObject({ mode: 'tempo', bpm: 60 })
    const seen: number[] = []
    for (let i = 0; i < 6 && !a.done; i++) { seen.push(a.coach.plan.bpm); a = advise(a.coach, run(1, { bpm: a.coach.plan.bpm })) }
    expect(a.done).toBe(true)
    expect(seen).toEqual([...seen].sort((x, y) => x - y))
    expect(a.coach.bestBpm).toBe(80)
  })
  it('slows down, then drops the clock, when it goes badly', () => {
    const c = { ...newCoach({ start: 60, goal: 80, hands: 'R', bars: 4, known: true }) }
    const a = advise(c, run(0.4))
    expect(a.coach.plan.bpm).toBeLessThan(60)
    expect(advise(a.coach, run(0.4)).coach.plan.mode).toBe('wait')
  })
  it('separates the hands when both together fall apart, picking the weaker one', () => {
    const c = newCoach({ start: 60, goal: 80, hands: 'LR', bars: 4, known: true })
    const a = advise(c, run(0.4, { hands: { R: { total: 10, hits: 8 }, L: { total: 10, hits: 1 } } }))
    expect(a.coach.plan.hands).toBe('L')
    expect(advise(a.coach, run(1)).coach.plan.hands).toBe('LR')
  })
  it('loops the one bad bar, then returns to the whole', () => {
    const bars = [0, 1, 2, 3, 4].map(bar => ({ bar, total: 4, hits: bar === 2 ? 0 : 4, wrong: 0 }))
    const r = run(0.8, { bars })
    expect(weakBar(r)).toBe(2)
    const a = advise(newCoach({ start: 60, goal: 80, hands: 'R', bars: 5, known: true }), r)
    expect(a.coach.plan.bars).toEqual([1, 2])
    expect(advise(a.coach, run(1)).coach.plan.bars).toBeNull()
  })
  it('always ends, however it goes', () => {
    for (const f of [0, 0.3, 0.6, 0.75, 0.86, 1]) {
      let a = advise(newCoach({ start: 60, goal: 200, hands: 'LR', bars: 4 }), run(f, { mode: 'wait' }))
      let n = 1
      while (!a.done) { a = advise(a.coach, run(f, { mode: a.coach.plan.mode, bpm: a.coach.plan.bpm })); expect(a.coach.plan.bpm).toBeGreaterThanOrEqual(40); if (++n > 20) throw new Error('never ends') }
    }
  })
  it('wrong keys cost something, and late playing costs a little', () => {
    expect(accuracy(run(1, { wrong: 10 }))).toBeLessThan(0.85)
    expect(quality(run(1, { offsets: Array(10).fill(0.3) }))).toBeLessThan(quality(run(1)))
  })
})

describe('across days', () => {
  it('spaces out good skills and brings back bad ones', () => {
    let s = updateSkill(undefined, 0.95, 0)
    let now = DAY
    for (let i = 0; i < 4; i++) { s = updateSkill(s, 0.95, now); now += s.stability * DAY }
    expect(s.stability).toBeGreaterThan(8)
    expect(dueness(s, s.last + DAY)).toBeLessThan(1)
    expect(dueness(updateSkill(s, 0.3, now), now + DAY)).toBeGreaterThan(1)
  })
  it('counts streaks across days and forgives an unfinished today', () => {
    const now = new Date(2026, 5, 10, 9).getTime()
    const days = { [dayKey(now - DAY)]: 60, [dayKey(now - 2 * DAY)]: 60 }
    expect(streak(days, now)).toBe(2)
    expect(streak({ ...days, [dayKey(now)]: 5 }, now)).toBe(3)
    expect(streak({}, now)).toBe(0)
  })
  it('finds and favours the slow chord change', () => {
    let p = {} as State['pairs']
    for (let i = 0; i < 3; i++) p = { ...p, 'C>G:L': updatePair(p['C>G:L'], 5, 0), 'C>F:L': updatePair(p['C>F:L'], 1, 0) }
    expect(slowestPair(p)).toBe('C>G:L')
    let g = 0
    for (let i = 0; i < 400; i++) if (nextChord('C', ['C', 'F', 'G'], 'L', p) === 'G') g++
    expect(g).toBeGreaterThan(260)
  })
})

describe('curriculum', () => {
  it('has unique ids, known units, and every skill can be named and drilled', () => {
    expect(new Set(LESSONS.map(l => l.id)).size).toBe(LESSONS.length)
    for (const l of LESSONS) {
      expect(UNITS[l.unit - 1].n).toBe(l.unit)
      for (const s of l.steps) if ('skill' in s) {
        expect(skillInfo(s.skill).name.length).toBeGreaterThan(2)
        expect(drill(s.skill, { skills: {} }), s.skill).not.toBeNull()
      }
    }
  })
  it('fits the first week into about 30 minutes a day of new material', () => {
    for (let u = 1; u <= 7; u++) {
      const m = LESSONS.filter(l => l.unit === u).reduce((s, l) => s + l.mins, 0)
      expect(m, `day ${u}`).toBeGreaterThanOrEqual(18)
      expect(m, `day ${u}`).toBeLessThanOrEqual(35)
    }
  })
})

/** Simulates a student for some days and returns the state. */
function simulate(days: number, talent: (skill: string) => number) {
  let s: State = { ...fresh(), onboarded: true, minutes: 35 }
  const start = new Date(2026, 0, 5, 18).getTime()
  const log: string[][] = []
  for (let d = 0; d < days; d++) {
    const now = start + d * DAY
    const ids = buildSession(s, now)
    log.push(ids)
    for (const id of ids) {
      const b = resolve(id, s)!
      for (const st of b.steps) if ('skill' in st) s = { ...s, skills: { ...s.skills, [st.skill]: updateSkill(s.skills[st.skill], talent(st.skill), now, 70) } }
      if (id.startsWith('lesson/')) s = { ...s, lessons: { ...s.lessons, [id.slice(7)]: now } }
    }
  }
  return { s, log }
}

describe('daily sessions', () => {
  it('day one starts at the very beginning', () => {
    const ids = buildSession({ ...fresh(), minutes: 35 }, Date.now())
    expect(ids[0]).toBe('lesson/d1-keys')
    expect(ids).toContain('lesson/d1-song')
  })
  it('a steady student finishes the first week’s material in about a week', () => {
    const { s, log } = simulate(8, () => 0.88)
    expect(LESSONS.filter(l => l.unit <= 6).every(l => s.lessons[l.id])).toBe(true)
    for (const ids of log) {
      expect(ids.length).toBeGreaterThanOrEqual(3)
      const mins = ids.reduce((m, id) => m + resolve(id, s)!.mins, 0)
      expect(mins).toBeLessThanOrEqual(50)
    }
    expect(log[2].some(i => i.startsWith('warmup/'))).toBe(true)
  })
  it('a struggling student gets less new material and more repair', () => {
    const slow = simulate(6, () => 0.4), fast = simulate(6, () => 0.95)
    expect(Object.keys(slow.s.lessons).length).toBeLessThan(Object.keys(fast.s.lessons).length)
  })
  it('still has something to do after the whole course', () => {
    const { log } = simulate(60, () => 0.9)
    expect(log[59].length).toBeGreaterThan(0)
  })
  it('“keep going” offers new blocks', () => {
    const s = { ...fresh(), minutes: 20 }
    const a = buildSession(s, 0)
    const b = buildSession(s, 0, a)
    expect(b.some(x => a.includes(x))).toBe(false)
  })
})
