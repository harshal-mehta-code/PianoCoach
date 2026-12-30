import { useSyncExternalStore } from 'react'
import { updatePair, updateSkill } from './adapt.ts'
import { buildSession, dayKey } from './session.ts'
import type { State } from './types.ts'

const KEY = 'pianocoach'

export const fresh = (): State => ({
  v: 1, name: '', onboarded: false, taste: 'both', minutes: 35,
  settings: { mic: true, noteNames: true, tick: true, latency: 0.06 },
  skills: {}, pairs: {}, lessons: {}, days: {}, session: null, songLevel: {}, imports: [],
})

function merge(raw: unknown): State {
  const base = fresh()
  if (!raw || typeof raw !== 'object' || (raw as State).v !== 1) return base
  const r = raw as State
  return { ...base, ...r, settings: { ...base.settings, ...r.settings } }
}

function load(): State {
  try {
    return merge(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return fresh()
  }
}

let state: State = typeof localStorage === 'undefined' ? fresh() : load()
const subs = new Set<() => void>()

export const getState = () => state
export function setState(fn: (s: State) => State) {
  state = fn(state)
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* private mode or full: keep going in memory */
  }
  subs.forEach(f => f())
}
export function useStore(): State {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, getState)
}

export const setSetting = (p: Partial<State['settings']>) => setState(s => ({ ...s, settings: { ...s.settings, ...p } }))

export const recordSkill = (id: string, q: number, bpm?: number) =>
  setState(s => ({ ...s, skills: { ...s.skills, [id]: updateSkill(s.skills[id], q, Date.now(), bpm) } }))

export const recordPair = (key: string, secs: number) =>
  setState(s => ({ ...s, pairs: { ...s.pairs, [key]: updatePair(s.pairs[key], secs, Date.now()) } }))

export const addPractice = (secs: number) =>
  setState(s => {
    const k = dayKey(Date.now())
    return { ...s, days: { ...s.days, [k]: Math.round((s.days[k] ?? 0) + secs) } }
  })

/** Today's plan, created on first look each day. */
export function ensureSession() {
  const today = dayKey(Date.now())
  if (state.session?.date === today && state.session.ids.length) return
  setState(s => ({ ...s, session: { date: today, ids: buildSession(s, Date.now()), done: [] } }))
}

export function finishBlock(id: string) {
  setState(s => ({
    ...s,
    lessons: id.startsWith('lesson/') ? { ...s.lessons, [id.slice(7)]: Date.now() } : s.lessons,
    session: s.session && s.session.ids.includes(id) && !s.session.done.includes(id) ? { ...s.session, done: [...s.session.done, id] } : s.session,
  }))
}

export function extendSession() {
  setState(s => {
    if (!s.session) return s
    const more = buildSession({ ...s, minutes: 15 }, Date.now(), s.session.ids)
    return { ...s, session: { ...s.session, ids: [...s.session.ids, ...more] } }
  })
}

export const exportData = () => JSON.stringify(state)
export function importData(text: string): boolean {
  try {
    const raw = JSON.parse(text)
    if (raw?.v !== 1 || typeof raw.skills !== 'object') return false
    setState(() => merge(raw))
    return true
  } catch {
    return false
  }
}
export const resetAll = () => setState(() => fresh())
