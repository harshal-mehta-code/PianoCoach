/** Simple outlined hands with finger numbers, as seen from above. */
const FINGERS = [
  { x: 60, y: 108, r: -44, h: 84, w: 26 }, // thumb
  { x: 62, y: 56, r: -9, h: 92, w: 22 },
  { x: 91, y: 44, r: -1, h: 100, w: 22 },
  { x: 119, y: 53, r: 7, h: 92, w: 21 },
  { x: 146, y: 78, r: 16, h: 74, w: 19 },
]
function Hand({ side }: { side: 'L' | 'R' }) {
  const flip = side === 'L'
  return (
    <svg className={`hand hand-${side}`} viewBox="0 0 180 230" aria-label={side === 'L' ? 'Left hand' : 'Right hand'} role="img">
      <g transform={flip ? 'translate(180 0) scale(-1 1)' : undefined}>
        <path className="skin" d="M52 128 Q50 118 60 116 L138 122 Q152 126 150 146 L142 200 Q138 222 118 224 L82 224 Q64 222 58 198 Z" />
        {FINGERS.map((f, i) => (
          <rect key={i} className="skin" x={f.x - f.w / 2} y={f.y - 14} width={f.w} height={f.h} rx={f.w / 2} transform={`rotate(${f.r} ${f.x} ${f.y + f.h - 20})`} />
        ))}
      </g>
      {FINGERS.map((f, i) => {
        // follow the fingertip through its rotation
        const a = (f.r * Math.PI) / 180, px = f.x, py = f.y + f.h - 20, dy = f.y - py
        const x = px - dy * Math.sin(a), y = py + dy * Math.cos(a)
        return <g key={i}><circle className="tip" cx={flip ? 180 - x : x} cy={y} r="13" /><text x={flip ? 180 - x : x} y={y}>{i + 1}</text></g>
      })}
      <text className="hand-name" x="90" y="186">{side === 'L' ? 'Left' : 'Right'}</text>
    </svg>
  )
}
export const FingerNumbers = () => <div className="hands"><Hand side="L" /><Hand side="R" /></div>

export function Posture() {
  return (
    <svg className="posture" viewBox="0 0 384 190" role="img" aria-label="A relaxed, curved hand above the keys, with the forearm level">
      <path className="guide" d="M22 72H214" />
      <text x="24" y="62">Forearm level</text>
      <path className="skin" d="M10 82 H150 Q176 80 196 74 Q222 66 240 80 Q256 92 258 122 Q259 134 250 135 Q242 135 240 124 Q236 106 224 104 Q210 104 196 112 Q176 120 150 118 L10 120 Z" />
      <path className="skin thumb" d="M188 104 Q208 110 224 124 Q231 131 225 136 Q219 140 211 133 Q196 122 180 116 Z" />
      <circle className="ball" cx="216" cy="122" r="17" />
      <text x="272" y="86">Curved,</text><text x="272" y="102">like holding</text><text x="272" y="118">a ball</text>
      {[0, 1, 2, 3, 4, 5, 6].map(i => <rect key={i} className="pk" x={148 + i * 27} y="140" width="25" height="34" rx="4" />)}
    </svg>
  )
}
