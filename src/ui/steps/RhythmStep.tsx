import { useEffect, useMemo, useRef, useState } from 'react'
import { quality } from '../../coach/adapt.ts'
import { learnLatency, Runner } from '../../coach/runner.ts'
import { getState, recordSkill, setSetting } from '../../coach/store.ts'
import type { RunResult, Step } from '../../coach/types.ts'
import { cheer, hush, now, playNote, tick, wake } from '../../audio/engine.ts'
import type { Score } from '../../music/score.ts'
import { useFrame, useInput, useMic } from '../hooks.ts'
import { Icon } from '../icons.tsx'

/** Tap a rhythm on any key (or the screen). Only the timing counts. */
export function RhythmStep({ step, onDone }: { step: Extract<Step, { k: 'rhythm' }>; onDone: (q: number) => void }) {
  const mic = useMic()
  const [phase, setPhase] = useState<'ready' | 'run' | 'after'>('ready')
  const [bpm, setBpm] = useState(step.bpm)
  const [res, setRes] = useState<RunResult | null>(null)
  const [count, setCount] = useState(0)
  const [, redraw] = useState(0)
  const runner = useRef<Runner | null>(null)
  const tries = useRef(0)
  const best = useRef(0)
  const head = useRef<HTMLDivElement>(null)
  const next = useRef(0)
  const timers = useRef<number[]>([])
  const pad = useRef<HTMLDivElement>(null)
  useEffect(() => () => { timers.current.forEach(clearTimeout); hush() }, [])

  const { score, cells, length } = useMemo(() => {
    let t = 0
    const cells: { t: number; d: number; rest: boolean }[] = []
    for (const p of step.pattern) { cells.push({ t, d: Math.abs(p), rest: p < 0 }); t += Math.abs(p) }
    const length = Math.ceil(t / 4) * 4
    const s: Score = { id: 'r', title: '', beats: 4, pickup: 0, length, bpm, chords: [], notes: cells.filter(c => !c.rest).map(c => ({ t: c.t, d: c.d, midi: 60, hand: 'R' })) }
    return { score: s, cells, length }
  }, [step, bpm])

  const start = async (speed = bpm) => {
    await wake()
    hush()
    timers.current.forEach(clearTimeout)
    timers.current = []
    setBpm(speed)
    const beat = 60 / speed
    const t0 = now() + 0.25
    for (let i = 0; i < 4; i++) {
      tick(t0 + i * beat, i === 0, false)
      timers.current.push(window.setTimeout(() => setCount(i + 1), (0.25 + i * beat) * 1000))
    }
    timers.current.push(window.setTimeout(() => setCount(0), (0.25 + 4 * beat) * 1000))
    const r = new Runner(score, 'tempo', speed, 0)
    r.onChange = () => redraw(x => x + 1)
    r.onDone = x => {
      tries.current++
      if (mic === 'on') setSetting({ latency: learnLatency(getState().settings.latency, x.offsets) })
      best.current = Math.max(best.current, quality(x))
      setRes(x)
      setPhase('after')
      cheer(quality(x) >= 0.68)
    }
    r.start(t0 + 4 * beat)
    runner.current = r
    next.current = 0
    setCount(0)
    setPhase('run')
  }
  const hit = (time: number) => {
    runner.current?.input({ type: 'key', midi: 60, time, source: 'touch' })
    pad.current?.animate([{ transform: 'scale(.985)', filter: 'brightness(1.25)' }, { transform: 'none', filter: 'none' }], 140)
  }
  useInput(e => {
    if (phase !== 'run') return
    hit(e.type === 'strike' ? e.time - getState().settings.latency : e.time)
  })
  useFrame(() => {
    const r = runner.current
    if (!r) return
    const t = now(), b = r.beatAt(t), beat = 60 / r.bpm
    while (next.current < length && next.current < b + 0.3) {
      const k = next.current++
      const at = t + (k - b) * beat
      if (at > t - 0.02) tick(at, k % 4 === 0, true)
    }
    if (head.current) head.current.style.left = `${Math.min(100, Math.max(0, (b / length) * 100))}%`
    r.update(t)
  }, phase === 'run')

  const marks = runner.current?.marks
  let k = -1
  const q = res ? quality(res) : 0
  const good = q >= 0.75
  const retrySlow = !good && tries.current >= 2
  return (
    <div className="prompt center" onPointerDown={e => { if (phase === 'run' && !(e.target as HTMLElement).closest('button')) { playNote(60, 0, 0.15, 0.5); hit(now()) } }}>
      <div className="ask wide">
        <h2>{phase === 'after' ? (good ? 'In the pocket' : 'Nearly there') : step.title}</h2>
        <p>{phase === 'after' ? (good ? 'That was steady and even.' : 'Count out loud: 1, 2, 3, 4. It really helps.') : step.tip}</p>
        <div className="rhythm" ref={pad} role="img" aria-label={`Rhythm: ${step.pattern.map(p => `${p < 0 ? 'rest ' : ''}${Math.abs(p)}`).join(', ')} beats`}>
          <div className="grid">{Array.from({ length }, (_, i) => <i key={i} className={i % 4 === 0 ? 'down' : ''} style={{ left: `${(i / length) * 100}%` }}><b>{(i % 4) + 1}</b></i>)}</div>
          {cells.map((c, i) => {
            if (!c.rest) k++
            const m = c.rest || phase === 'ready' ? '' : marks?.[k] ?? ''
            return <div key={i} className={`cell ${c.rest ? 'rest' : ''} ${m}`} style={{ left: `${(c.t / length) * 100}%`, width: `calc(${(c.d / length) * 100}% - 4px)` }}>{c.rest ? 'rest' : ''}</div>
          })}
          {phase === 'run' && <div className="head" ref={head} />}
        </div>
        {phase === 'run' ? (
          <p className="tap" aria-live="assertive">{count ? count : 'Tap any key, or tap here'}</p>
        ) : phase === 'ready' ? (
          <button className="btn primary" onClick={() => void start()}>Start at {bpm} bpm</button>
        ) : (
          <div className="row">
            {good ? (
              <button className="btn primary" onClick={() => { recordSkill(step.skill, best.current, bpm); onDone(best.current) }}>Continue</button>
            ) : (
              <button className="btn primary" onClick={() => void start(retrySlow ? Math.max(48, Math.round(bpm * 0.85)) : bpm)}>{retrySlow ? 'Try it slower' : 'Try again'}</button>
            )}
            <button className="btn ghost" onClick={() => (good ? void start(Math.round(bpm * 1.15)) : (recordSkill(step.skill, best.current), onDone(best.current)))}>
              {good ? <><Icon n="redo" />Faster</> : 'Move on for today'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
