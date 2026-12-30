import { memo } from 'react'
import { isBlack, pitchName, whiteIndex, type Hand } from '../music/theory.ts'

export interface KeyMark {
  hand?: Hand
  label?: string
  state?: 'next' | 'good' | 'bad' | 'on'
}

const isWhite = (n: number) => !isBlack(n)

/** Widens a range to whole white keys and at least `min` of them, staying on a 61-key keyboard. */
export function fitRange(lo: number, hi: number, min: number): [number, number] {
  while (!isWhite(lo)) lo--
  while (!isWhite(hi)) hi++
  let up = true
  while (whiteIndex(hi) - whiteIndex(lo) + 1 < min) {
    if ((up && hi < 96) || lo <= 36) { hi++; while (!isWhite(hi)) hi++ } else { lo--; while (!isWhite(lo)) lo-- }
    up = !up
    if (lo <= 36 && hi >= 96) break
  }
  return [lo, hi]
}

/** Tall enough to read, never more than a slice of the screen. */
export const keyHeight = (width: number) => Math.round(Math.max(92, Math.min(190, width * 0.24, window.innerHeight * 0.27)))

export function keyRect(n: number, lo: number, hi: number, width: number) {
  const whites = whiteIndex(hi) - whiteIndex(lo) + 1
  const w = width / whites
  const i = whiteIndex(n) - whiteIndex(lo)
  if (isWhite(n)) return { x: i * w, w }
  const bw = w * 0.6
  return { x: (i + 1) * w - bw / 2, w: bw }
}

interface Props {
  lo: number
  hi: number
  width: number
  height: number
  marks?: Map<number, KeyMark>
  names?: boolean
  onPress?: (midi: number) => void
}

export const Keyboard = memo(function Keyboard({ lo, hi, width, height, marks, names, onPress }: Props) {
  if (width <= 0) return <div style={{ height }} />
  const keys: number[] = []
  for (let n = lo; n <= hi; n++) keys.push(n)
  const draw = (n: number) => {
    const { x, w } = keyRect(n, lo, hi, width)
    const black = !isWhite(n)
    const m = marks?.get(n)
    const h = black ? height * 0.62 : height
    const cls = ['key', black ? 'black' : 'white', m?.state && `is-${m.state}`, m?.hand && `hand-${m.hand}`].filter(Boolean).join(' ')
    const r = Math.min(w * (black ? 0.42 : 0.36), 17)
    const cy = h - r - (black ? 7 : names ? 27 : 10)
    return (
      <g key={n} data-midi={n} className={cls} onPointerDown={onPress && (e => { e.preventDefault(); onPress(n) })}>
        <rect x={x + (black ? 0 : 0.75)} y={-8} width={w - (black ? 0 : 1.5)} height={h + 8 - (black ? 0 : 1)} rx={black ? 4 : 6} />
        {m?.label && (
          <>
            <circle className="dot" cx={x + w / 2} cy={cy} r={r} />
            <text className="dot-text" x={x + w / 2} y={cy} fontSize={Math.min(r * 1.25, m.label.length > 1 ? r : 20)}>{m.label}</text>
          </>
        )}
        {names && !black && w > 15 && (
          <text className="key-name" x={x + w / 2} y={h - 12} fontSize={Math.min(13, w * 0.5)}>
            {pitchName(n)}
          </text>
        )}
        {n === 60 && !black && <path className="middle-c" d={`M${x + w / 2 - 4} ${h - 3.5}h8`} />}
      </g>
    )
  }
  return (
    <svg className="keyboard" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Piano keys">
      {keys.filter(isWhite).map(draw)}
      {keys.filter(n => !isWhite(n)).map(draw)}
    </svg>
  )
})
