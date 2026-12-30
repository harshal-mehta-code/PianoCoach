import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { advise, newCoach, quality, type Advice, type Coach } from '../../coach/adapt.ts'
import { cut, handsOf, scoreOf } from '../../coach/refs.ts'
import { learnLatency, Runner } from '../../coach/runner.ts'
import { getState, recordSkill, setSetting, useStore } from '../../coach/store.ts'
import type { RunResult, Step } from '../../coach/types.ts'
import { cheer, hush, now, playNote, playScore, tick, wake } from '../../audio/engine.ts'
import { touchKey } from '../../audio/input.ts'
import { barCount } from '../../music/score.ts'
import { useFrame, useInput, useMic, useMidi, useWidth } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { fitRange, Keyboard, keyHeight, type KeyMark } from '../Keyboard.tsx'
import { Lane } from '../Lane.tsx'

type Props = { step: Extract<Step, { k: 'play' }>; onDone: (q: number) => void }
type Phase = 'ready' | 'demo' | 'count' | 'run' | 'after'

export function PlayStep({ step, onDone }: Props) {
  const { settings } = useStore()
  const mic = useMic()
  const midi = useMidi()
  const [wrap, width] = useWidth<HTMLDivElement>()
  const [stage, laneH] = useLaneHeight()

  const base = useMemo(() => {
    const s = scoreOf(step.ref)
    return cut(s, step.bars, step.hands ?? handsOf(s))
  }, [step])
  const [coach, setCoach] = useState<Coach>(() => newCoach({
    start: step.start, goal: step.goal, hands: handsOf(base), bars: barCount(base),
    known: (getState().skills[step.skill]?.score ?? 0) > 0.75,
  }))
  const [phase, setPhase] = useState<Phase>('ready')
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [last, setLast] = useState<RunResult | null>(null)
  const [count, setCount] = useState(0)
  const [, redraw] = useState(0)
  const runner = useRef<Runner | null>(null)
  const demo = useRef<{ t0: number; bpm: number; end: number } | null>(null)
  const nextTick = useRef(0)
  const shownAt = useRef(0)
  const timers = useRef<number[]>([])

  const plan = coach.plan
  const score = useMemo(() => cut(base, plan.bars, plan.hands), [base, plan.bars?.[0], plan.bars?.[1], plan.hands])
  const [lo, hi] = useMemo(() => {
    const ms = base.notes.map(n => n.midi)
    return fitRange(Math.min(...ms), Math.max(...ms), width > 900 ? 17 : width > 560 ? 14 : 9)
  }, [base, width])

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => () => { clear(); hush() }, [])
  const later = (f: () => void, ms: number) => timers.current.push(window.setTimeout(f, ms))

  const finishRun = useCallback((r: RunResult) => {
    // the mic hears things a moment late; learn how late on this device
    const s = getState()
    if (r.mode === 'tempo' && mic === 'on' && !midi) {
      const l = learnLatency(s.settings.latency, r.offsets)
      if (Math.abs(l - s.settings.latency) > 0.004) setSetting({ latency: l })
      const shift = l - s.settings.latency
      r = { ...r, offsets: r.offsets.map(o => o - shift) }
    }
    const a = advise(coach, r)
    setLast(r)
    setAdvice(a)
    setPhase('after')
    shownAt.current = now()
    cheer(quality(r) >= 0.68)
  }, [coach, mic, midi])

  const begin = async (c: Coach = coach) => {
    await wake()
    clear()
    hush()
    demo.current = null
    const sc = cut(base, c.plan.bars, c.plan.hands)
    const r = new Runner(sc, c.plan.mode, c.plan.bpm, getState().settings.latency)
    runner.current = r
    r.onChange = () => redraw(x => x + 1)
    setAdvice(null)
    if (c.plan.mode === 'wait') {
      r.start(now() + 0.25)
      setPhase('run')
      return
    }
    // count-in: one bar (two for very short bars)
    const beat = 60 / c.plan.bpm
    const n = sc.beats
    const t0 = now() + 0.25
    for (let i = 0; i < n; i++) {
      tick(t0 + i * beat, i === 0, false)
      later(() => setCount(i + 1), (0.25 + i * beat) * 1000)
    }
    r.start(t0 + n * beat)
    nextTick.current = 0
    setCount(0)
    setPhase('count')
    later(() => setPhase('run'), (0.25 + (n - 0.35) * beat) * 1000)
  }
  // the latest finishRun, without restarting a run in progress
  const finishRef = useRef(finishRun)
  finishRef.current = finishRun

  const listen = async () => {
    await wake()
    clear()
    hush()
    const bpm = Math.max(plan.bpm, Math.round(step.goal * 0.9))
    const { t0, secs } = playScore(score, bpm)
    demo.current = { t0, bpm, end: t0 + secs }
    runner.current = null
    setPhase('demo')
  }
  const stop = () => {
    clear(); hush()
    demo.current = null
    runner.current = null
    setPhase('ready')
  }

  useInput(e => {
    if (e.type === 'key' && e.source === 'touch') playNote(e.midi, 0, 0.5, 0.6)
    if (phase === 'after' && e.type !== 'key' && e.time > shownAt.current + 1.6) { go(); return }
    if ((phase === 'run' || phase === 'count') && runner.current) runner.current.input(e)
  })

  useFrame(() => {
    const t = now()
    const r = runner.current
    if (phase === 'demo' && demo.current && t > demo.current.end + 0.3) stop()
    if ((phase === 'run' || phase === 'count') && r) {
      r.onDone = x => finishRef.current(x)
      if (r.mode === 'tempo' && settings.tick) {
        const beat = 60 / r.bpm
        while (nextTick.current < score.length && nextTick.current * beat < (r.beatAt(t) + 0.3) * beat) {
          const b = nextTick.current++
          const at = t + (b - r.beatAt(t)) * beat
          if (at > t - 0.02) tick(at, Math.abs((b - score.pickup) % score.beats) < 0.01, true)
        }
      }
      r.update(t)
      const key = r.expected(t).map(n => n.midi).join() + '|' + [...r.wrongKeys.keys()].join()
      if (key !== seen.current) { seen.current = key; redraw(x => x + 1) }
    }
  }, phase !== 'ready' && phase !== 'after')
  const seen = useRef('')

  const go = () => {
    if (!advice) return
    if (advice.done) { complete(advice.coach); return }
    setCoach(advice.coach)
    void begin(advice.coach)
  }
  const complete = (c: Coach) => {
    const q = c.bestQ || (last ? quality(last) * 0.75 : 0.4)
    recordSkill(step.skill, step.bars ? q * 0.92 : q, step.bars ? undefined : c.bestBpm || undefined)
    onDone(q)
  }

  // keyboard highlights
  const marks = new Map<number, KeyMark>()
  const r = runner.current
  if (r && (phase === 'run' || phase === 'count')) {
    const t = now()
    if (phase === 'run' || r.mode === 'wait') for (const n of r.expected(t)) marks.set(n.midi, { hand: n.hand, label: n.finger ? String(n.finger) : undefined, state: 'next' })
    for (const k of r.wrongKeys.keys()) marks.set(k, { state: 'bad' })
  } else if (phase !== 'demo') {
    const first = score.notes[0]
    score.notes.filter(n => first && n.t === first.t).forEach(n => marks.set(n.midi, { hand: n.hand, label: n.finger ? String(n.finger) : undefined, state: 'next' }))
  }

  const beat = () => {
    if (demo.current) return Math.min(score.length, ((now() - demo.current.t0) * demo.current.bpm) / 60)
    if (runner.current && phase !== 'after') return runner.current.beatAt(now())
    return phase === 'after' ? score.length : -0.15
  }
  const keyH = keyHeight(width)
  const mode = plan.mode === 'wait' ? 'At your own pace' : `${plan.bpm} bpm`
  const what = [plan.bars ? (plan.bars[0] === plan.bars[1] ? `Bar ${plan.bars[0] + 1}` : `Bars ${plan.bars[0] + 1}–${plan.bars[1] + 1}`) : null, plan.hands !== coach.hands ? (plan.hands === 'L' ? 'Left hand only' : 'Right hand only') : null].filter(Boolean).join(', ')
  const listening = mic === 'on' || midi

  return (
    <div className="play" ref={wrap}>
      <div className="lane" ref={stage}>
        <Lane score={score} lo={lo} hi={hi} width={width} height={laneH} beat={beat} marks={() => runner.current?.marks ?? null} glide={plan.mode === 'wait' && !demo.current} />
        {phase === 'count' && <div className="count" key={count} aria-live="assertive">{count || ''}</div>}
        {phase === 'ready' && (
          <div className="sheet">
            <h2>{step.title}</h2>
            <p>{step.tip}</p>
            <p className="chips"><span>{mode}</span>{what && <span>{what}</span>}<HandKey hands={plan.hands} /></p>
            <div className="row">
              <button className="btn primary" onClick={() => void begin()}>{plan.mode === 'wait' ? 'Start slowly' : 'Start'}</button>
              <button className="btn ghost" onClick={() => void listen()}><Icon n="ear" />Hear it</button>
            </div>
            {!listening && <p className="hint">The microphone is off, so tap the keys on screen or turn listening on above.</p>}
          </div>
        )}
        {phase === 'after' && advice && last && (
          <div className="sheet" aria-live="polite">
            <h2>{advice.title}</h2>
            <p>{advice.note}</p>
            <Result r={last} />
            <div className="row">
              <button className="btn primary" onClick={go}>{advice.done ? 'Continue' : nextLabel(advice.coach)}</button>
              <button className="btn ghost" onClick={() => void begin()}><Icon n="redo" />Same again</button>
            </div>
            {!advice.done && <button className="link" onClick={() => complete(advice.coach)}>Move on for today</button>}
            {listening && <p className="hint">Hands busy? Play any key to go on.</p>}
          </div>
        )}
        {phase === 'demo' && <button className="btn float" onClick={stop}><Icon n="stop" />Stop</button>}
        {(phase === 'run' || phase === 'count') && (
          <div className="tools">
            <button className="btn small" onClick={() => void begin()}><Icon n="redo" size={18} />Restart</button>
            {plan.mode === 'tempo' && plan.bpm > 40 && (
              <button className="btn small" onClick={() => { const c = { ...coach, plan: { ...plan, bpm: Math.max(40, Math.round(plan.bpm * 0.8)) } }; setCoach(c); void begin(c) }}><Icon n="slow" size={18} />Slower</button>
            )}
            {plan.mode === 'wait' && <button className="btn small" onClick={() => runner.current?.skip(now())}>I played it</button>}
            <span className="pill">{[mode, what].filter(Boolean).join(', ')}</span>
          </div>
        )}
      </div>
      <Keyboard lo={lo} hi={hi} width={width} height={keyH} marks={marks} names={settings.noteNames} onPress={touchKey} />
    </div>
  )
}

const nextLabel = (c: Coach) => {
  const p = c.plan
  if (p.bars) return 'Loop that part'
  if (p.hands !== c.hands) return p.hands === 'L' ? 'Left hand alone' : 'Right hand alone'
  return p.mode === 'wait' ? 'Try again slowly' : `Play at ${p.bpm} bpm`
}

const HandKey = ({ hands }: { hands: string }) => (
  <>
    {hands.includes('L') && <span><i className="sw L" />Left hand</span>}
    {hands.includes('R') && <span><i className="sw R" />Right hand</span>}
  </>
)

function Result({ r }: { r: RunResult }) {
  const mid = r.offsets.length > 3 ? [...r.offsets].sort((a, b) => a - b)[r.offsets.length >> 1] : 0
  const drift = r.offsets.length ? r.offsets.reduce((s, o) => s + Math.abs(o), 0) / r.offsets.length : 0
  const beat = 60 / r.bpm
  const t = drift < beat * 0.09 ? 'Steady' : mid > beat * 0.08 ? 'A bit late' : mid < -beat * 0.08 ? 'A bit early' : 'Uneven'
  return (
    <dl className="result">
      <div><dt>Notes</dt><dd>{r.hits} of {r.total}</dd></div>
      <div><dt>Wrong keys</dt><dd>{r.wrong}</dd></div>
      {r.mode === 'tempo' && r.offsets.length > 3 && <div><dt>Timing</dt><dd>{t}</dd></div>}
    </dl>
  )
}

function useLaneHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(300)
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(e => setH(Math.floor(e[0].contentRect.height)))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, h] as const
}
