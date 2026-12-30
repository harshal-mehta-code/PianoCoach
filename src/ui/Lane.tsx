import { useRef } from 'react'
import { isBlack, prettyChord } from '../music/theory.ts'
import type { Score } from '../music/score.ts'
import type { Mark } from '../coach/runner.ts'
import { useFrame } from './hooks.ts'
import { keyRect } from './Keyboard.tsx'

const COLOR = { R: '#D97F06', L: '#2F8FD0' }
const DEEP = { R: '#B36600', L: '#1F72AC' }

interface Props {
  score: Score
  lo: number
  hi: number
  width: number
  height: number
  /** Current position in beats; read every frame. */
  beat: () => number
  marks: () => Mark[] | null
  /** Glide between positions instead of jumping (wait mode). */
  glide?: boolean
}

export function Lane({ score, lo, hi, width, height, beat, marks, glide }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const pos = useRef<number | null>(null)
  useFrame(() => {
    const c = ref.current
    if (!c || width <= 0) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    if (c.width !== Math.round(width * dpr) || c.height !== Math.round(height * dpr)) {
      c.width = Math.round(width * dpr)
      c.height = Math.round(height * dpr)
    }
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    const target = beat()
    const p = pos.current === null || !glide ? target : pos.current + (target - pos.current) * 0.22
    pos.current = p
    const ppb = Math.max(46, Math.min(96, height / 5))
    const y = (t: number) => height - (t - p) * ppb
    const top = p + height / ppb + 1

    // bar and beat lines
    for (let b = Math.max(0, Math.floor(p)); b <= Math.min(score.length, top); b++) {
      const bar = Math.abs((b - score.pickup) % score.beats) < 0.01
      g.fillStyle = bar ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.055)'
      g.fillRect(0, Math.round(y(b)), width, 1)
    }

    const ms = marks()
    const font = (px: number) => `700 ${px}px "Gabarito Variable", system-ui, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    score.notes.forEach((n, i) => {
      if (n.t > top || n.t + n.d < p - 1) return
      const r = keyRect(n.midi, lo, hi, width)
      const w = Math.min(r.w - 3, 46)
      const x = r.x + (r.w - w) / 2
      const y1 = y(n.t)
      const y0 = y(n.t + n.d) + 3
      const m = ms?.[i] ?? 'todo'
      g.globalAlpha = m === 'miss' ? 0.28 : 1
      g.fillStyle = m === 'hit' ? '#EAF6F1' : isBlack(n.midi) ? DEEP[n.hand] : COLOR[n.hand]
      g.beginPath()
      g.roundRect(x, y0, w, Math.max(8, y1 - y0), Math.min(9, w / 2.4))
      g.fill()
      if (n.finger && w > 11) {
        g.fillStyle = m === 'hit' ? '#0E2429' : '#fff'
        const size = Math.min(19, w * 0.78)
        g.font = font(size)
        const ty = Math.min(y1 - size * 0.72, height - size * 0.72)
        if (ty > y0 + size * 0.4 || y1 - y0 < size * 1.3) g.fillText(String(n.finger), x + w / 2, y1 - y0 < size * 1.3 ? (y0 + y1) / 2 : ty)
      }
      g.globalAlpha = 1
    })

    // chord names ride along the left edge
    g.textAlign = 'left'
    g.font = font(15)
    for (const c of score.chords) {
      if (c.t < p - 0.5 || c.t > top) continue
      const cy = y(c.t) - 14
      const label = prettyChord(c.name)
      const tw = g.measureText(label).width
      g.fillStyle = 'rgba(9,24,28,.82)'
      g.beginPath()
      g.roundRect(6, cy - 12, tw + 16, 24, 7)
      g.fill()
      g.fillStyle = '#CFE3DD'
      g.fillText(label, 14, cy + 1)
    }
    // where notes land
    g.fillStyle = 'rgba(234,246,241,.85)'
    g.fillRect(0, height - 2, width, 2)
  })
  return <canvas ref={ref} style={{ width, height, display: 'block' }} aria-hidden="true" />
}
