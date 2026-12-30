import { pitchName, whiteIndex } from '../music/theory.ts'
import { BASS, TREBLE } from './clefs.ts'

/** A minimal five-line staff with quarter-note heads. */
export function Staff({ clef, notes, labels, color }: { clef: 'treble' | 'bass'; notes: number[]; labels?: boolean; color?: string }) {
  const sp = 16 // staff space
  const bottomLine = clef === 'treble' ? whiteIndex(64) : whiteIndex(43) // E4 / G2
  const y0 = 128 // bottom line
  const gap = 44
  const W = 104 + notes.length * gap
  const yOf = (n: number) => y0 - ((whiteIndex(n) - bottomLine) * sp) / 2
  const k = sp / 250
  return (
    <svg className="staff" viewBox={`0 0 ${W} 196`} role="img" aria-label={`${clef} clef: ${labels ? notes.map(n => pitchName(n)).join(', ') : 'notes to read'}`}>
      {[0, 1, 2, 3, 4].map(i => <line key={i} x1="6" x2={W - 6} y1={y0 - i * sp} y2={y0 - i * sp} />)}
      <path className="ink" d={clef === 'treble' ? TREBLE : BASS} transform={`translate(14 ${clef === 'treble' ? y0 - sp : y0 - 3 * sp}) scale(${k} ${-k})`} />
      {notes.map((n, i) => {
        const x = 92 + i * gap
        const y = yOf(n)
        const up = y > y0 - 2 * sp
        const ledgers: number[] = []
        for (let l = y0 + sp; l <= y + 1; l += sp) ledgers.push(l)
        for (let l = y0 - 5 * sp; l >= y - 1; l -= sp) ledgers.push(l)
        return (
          <g key={i} style={color ? { color } : undefined}>
            {ledgers.map(l => <line key={l} x1={x - 15} x2={x + 15} y1={l} y2={l} />)}
            <ellipse className="ink" cx={x} cy={y} rx="9.6" ry="7" transform={`rotate(-22 ${x} ${y})`} />
            <line className="stem" x1={up ? x + 8.6 : x - 8.6} x2={up ? x + 8.6 : x - 8.6} y1={y} y2={up ? y - 50 : y + 50} />
            {labels && <text x={x} y="186">{pitchName(n)}</text>}
          </g>
        )
      })}
    </svg>
  )
}
