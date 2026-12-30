import { useEffect, useRef, useState } from 'react'
import { scoreOf } from '../../coach/refs.ts'
import type { Step, Visual } from '../../coach/types.ts'
import { hush, now, playChord, playNote, playScore, wake } from '../../audio/engine.ts'
import { chordFingers, practiceVoicing } from '../../music/theory.ts'
import { FingerNumbers, Posture } from '../Hands.tsx'
import { useWidth } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { fitRange, Keyboard, type KeyMark } from '../Keyboard.tsx'
import { Staff } from '../Staff.tsx'

function KeysVisual({ v }: { v: Extract<Visual, { type: 'keys' }> }) {
  const [wrap, width] = useWidth<HTMLDivElement>()
  // a mark of -1 means "this whole chord", with its fingering
  const list = v.marks.flatMap(m => {
    if (m.midi >= 0) return [m]
    const notes = practiceVoicing(m.label!, m.hand!)
    const f = chordFingers(m.label!, m.hand!)
    return notes.map((midi, i) => ({ midi, label: String(f[i]), hand: m.hand }))
  })
  const marks = new Map<number, KeyMark>(list.map(m => [m.midi, { hand: m.hand ?? 'R', label: m.label, state: 'next' as const }]))
  const ms = list.map(m => m.midi)
  const [lo, hi] = fitRange(v.from ?? Math.min(...ms), v.to ?? Math.max(...ms), 8)
  return (
    <div className="keys-visual" ref={wrap}>
      <Keyboard lo={lo} hi={hi} width={width} height={Math.min(190, Math.max(120, width * 0.3))} marks={marks} names onPress={n => { void wake().then(() => playNote(n, 0, 0.8)) }} />
    </div>
  )
}

export function TeachStep({ step, onDone }: { step: Extract<Step, { k: 'teach' }>; onDone: () => void }) {
  const [playing, setPlaying] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => { clearTimeout(timer.current); hush() }, [])
  const listen = async () => {
    if (!step.listen) return
    if (playing) { hush(); clearTimeout(timer.current); setPlaying(false); return }
    await wake()
    hush()
    let end: number
    if ('chord' in step.listen) {
      end = now() + 0.05
      const right = step.visual?.type === 'keys' && step.visual.marks[0]?.hand === 'R'
      for (const c of step.listen.chord) end = playChord(practiceVoicing(c, right ? 'R' : 'L'), end, 1.3)
    } else {
      const s = scoreOf(step.listen)
      const p = playScore(s, s.bpm)
      end = p.t0 + p.secs
    }
    setPlaying(true)
    timer.current = window.setTimeout(() => setPlaying(false), (end - now()) * 1000)
  }
  const v = step.visual
  return (
    <div className="teach">
      <div className="teach-body">
        {v && (
          <div className="visual">
            {v.type === 'fingers' && <FingerNumbers />}
            {v.type === 'posture' && <Posture />}
            {v.type === 'staff' && <div className="staff-card"><Staff clef={v.clef} notes={v.notes} labels={v.labels} /></div>}
            {v.type === 'keys' && <KeysVisual v={v} />}
          </div>
        )}
        <h2>{step.title}</h2>
        <p>{step.body}</p>
        <div className="row">
          <button className="btn primary" onClick={() => { hush(); onDone() }}>Got it</button>
          {step.listen && <button className="btn ghost" onClick={() => void listen()}><Icon n={playing ? 'stop' : 'ear'} />{playing ? 'Stop' : 'Listen'}</button>}
        </div>
      </div>
    </div>
  )
}
