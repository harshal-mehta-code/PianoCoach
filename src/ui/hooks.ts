import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { hasMidi, micState, onInput, subscribeState, type InputEvent } from '../audio/input.ts'

/** Width of an element, tracked even if it appears later or is swapped out. */
export function useWidth<T extends HTMLElement>() {
  const [w, setW] = useState(0)
  const seen = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: T | null) => {
    seen.current?.disconnect()
    seen.current = null
    if (!el) return
    setW(Math.floor(el.getBoundingClientRect().width))
    seen.current = new ResizeObserver(e => setW(Math.floor(e[0].contentRect.width)))
    seen.current.observe(el)
  }, [])
  return [ref, w] as const
}

export function useInput(f: (e: InputEvent) => void, active = true) {
  const r = useRef(f)
  r.current = f
  useEffect(() => (active ? onInput(e => r.current(e)) : undefined), [active])
}

/** Calls back once per frame while active. */
export function useFrame(f: () => void, active = true) {
  const r = useRef(f)
  r.current = f
  useEffect(() => {
    if (!active) return
    let id = 0
    const loop = () => { r.current(); id = requestAnimationFrame(loop) }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [active])
}

export const useMic = () => useSyncExternalStore(subscribeState, micState)
export const useMidi = () => useSyncExternalStore(subscribeState, hasMidi)

/** Keeps the screen on during practice, where the browser allows it. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let alive = true
    const get = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock?.request('screen').then(l => { if (alive) lock = l; else void l.release() }).catch(() => {})
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { alive = false; document.removeEventListener('visibilitychange', get); void lock?.release() }
  }, [])
}
