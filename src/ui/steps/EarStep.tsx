import { useEffect, useMemo, useRef, useState } from 'react'
import { Runner } from '../../coach/runner.ts'
import { getState, recordSkill, useStore } from '../../coach/store.ts'
import type { EarGame, Step } from '../../coach/types.ts'
import { hush, now, playChord, playNote, wake } from '../../audio/engine.ts'
import { touchKey } from '../../audio/input.ts'
import type { Score } from '../../music/score.ts'
import { pitchName, voice } from '../../music/theory.ts'
import { useFrame, useInput, useWidth } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { Keyboard, keyHeight, type KeyMark } from '../Keyboard.tsx'

interface Question { play: () => number; choices: string[]; answer: string; reveal: string }
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const WHITE = [60, 62, 64, 65, 67, 69, 71, 72]
const seq = (ns: number[], gap = 0.62) => { const t = now() + 0.08; ns.forEach((n, i) => playNote(n, t + i * gap, gap * 1.15, 0.7)); return t + ns.length * gap + 0.3 }

const INTERVALS = [
  { s: 12, n: 'Octave' }, { s: 7, n: 'Fifth' }, { s: 4, n: 'Third' },
  { s: 5, n: 'Fourth' }, { s: 2, n: 'Second' }, { s: 9, n: 'Sixth' },
]

/** Makes the next question; `level` 0..1 widens the choices and shrinks the differences. */
function make(game: EarGame, level: number): Question {
  if (game === 'highlow') {
    const size = level < 0.6 ? pick([5, 7, 9, 12]) : level < 0.85 ? pick([2, 3, 4, 5]) : pick([1, 2, 3])
    const up = Math.random() < 0.5
    const a = 58 + Math.floor(Math.random() * 14), b = a + (up ? size : -size)
    return { play: () => seq([a, b]), choices: ['Higher', 'Lower'], answer: up ? 'Higher' : 'Lower', reveal: up ? 'It went up.' : 'It went down.' }
  }
  if (game === 'step') {
    const step = Math.random() < 0.5
    const i = Math.floor(Math.random() * 5)
    const j = i + (step ? 1 : pick(level < 0.7 ? [3, 4] : [2, 3]))
    const [a, b] = Math.random() < 0.5 ? [i, j] : [j, i]
    const x = WHITE[a], y = WHITE[Math.min(7, b)]
    return { play: () => seq([x, y]), choices: ['Step', 'Skip'], answer: step ? 'Step' : 'Skip', reveal: `${pitchName(x)} to ${pitchName(y)}.` }
  }
  if (game === 'majmin') {
    const major = Math.random() < 0.5, r = 55 + Math.floor(Math.random() * 10)
    return { play: () => playChord([r, r + (major ? 4 : 3), r + 7], now() + 0.08, 1.7), choices: ['Major', 'Minor'], answer: major ? 'Major' : 'Minor', reveal: major ? 'Bright, so major.' : 'Darker, so minor.' }
  }
  if (game === 'interval') {
    const set = INTERVALS.slice(0, level < 0.6 ? 3 : level < 0.8 ? 4 : 6), x = pick(set), r = 55 + Math.floor(Math.random() * 10)
    return { play: () => seq([r, r + x.s], 0.7), choices: set.map(s => s.n), answer: x.n, reveal: `${pitchName(r)} up to ${pitchName(r + x.s)}: ${/^O/.test(x.n) ? 'an' : 'a'} ${x.n.toLowerCase()}.` }
  }
  const set = level < 0.6 ? ['C', 'F', 'G'] : level < 0.8 ? ['C', 'F', 'G', 'Am'] : ['C', 'F', 'G', 'Am', 'Dm', 'Em']
  const c = pick(set)
  return {
    play: () => { const t = playChord(voice('C', 48), now() + 0.08, 0.9); return playChord(voice(c, 48), t + 0.15, 1.6) },
    choices: set, answer: c, reveal: `C, then ${c}.`,
  }
}

type Props = { step: Extract<Step, { k: 'ear' }>; onDone: (q: number) => void }

export function EarStep(props: Props) {
  return props.step.game === 'echo' ? <Echo {...props} /> : <Choice {...props} />
}

function Choice({ step, onDone }: Props) {
  const base = useMemo(() => getState().skills[step.skill]?.score ?? 0.4, [step])
  const [i, setI] = useState(-1)
  const [q, setQ] = useState<Question | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const right = useRef(0)
  const level = useRef(base)
  const timer = useRef(0)
  useEffect(() => () => { clearTimeout(timer.current); hush() }, [])

  const next = async () => {
    await wake()
    hush()
    clearTimeout(timer.current)
    if (i + 1 >= step.rounds) {
      const s = right.current / step.rounds
      recordSkill(step.skill, s)
      onDone(s)
      return
    }
    const nq = make(step.game, level.current)
    setQ(nq); setPicked(null); setI(i + 1)
    timer.current = window.setTimeout(() => nq.play(), 120)
  }
  const answer = (c: string) => {
    if (!q || picked) return
    setPicked(c)
    hush()
    const ok = c === q.answer
    if (ok) right.current++
    level.current = Math.min(1, Math.max(0, level.current + (ok ? 0.06 : -0.1)))
    timer.current = window.setTimeout(ok ? () => void next() : () => q.play(), ok ? 950 : 500)
  }
  return (
    <div className="prompt center">
      <div className="ask">
        {i < 0 ? (
          <>
            <h2>{step.title}</h2>
            <p>Listen, then choose. It gets trickier as you get better.</p>
            <button className="btn primary" onClick={() => void next()}>Start</button>
          </>
        ) : (
          <>
            <div className="pips" aria-label={`Question ${i + 1} of ${step.rounds}`}>{Array.from({ length: step.rounds }, (_, k) => <i key={k} className={k < i || (k === i && picked) ? 'on' : ''} />)}</div>
            <button className="listen" onClick={() => { hush(); q?.play() }} aria-label="Play it again"><Icon n="ear" size={44} /><span>Play again</span></button>
            <div className={`choices n${q!.choices.length}`}>
              {q!.choices.map(c => (
                <button key={c} className={`btn choice ${picked ? (c === q!.answer ? 'good' : c === picked ? 'bad' : 'dim') : ''}`} onClick={() => answer(c)}>
                  {picked && c === q!.answer && <Icon n="check" />}{c}
                </button>
              ))}
            </div>
            <p className="note" aria-live="polite">{picked ? (picked === q!.answer ? `Yes! ${q!.reveal}` : `Not quite. ${q!.reveal}`) : '\u00a0'}</p>
            {picked && picked !== q!.answer && <button className="btn primary" onClick={() => void next()}>Next</button>}
          </>
        )}
      </div>
    </div>
  )
}

/** Hear a short phrase, play it back. */
function Echo({ step, onDone }: Props) {
  const { settings } = useStore()
  const [wrap, width] = useWidth<HTMLDivElement>()
  const [i, setI] = useState(-1)
  const [, redraw] = useState(0)
  const [msg, setMsg] = useState('')
  const level = useRef(getState().skills[step.skill]?.score ?? 0.4)
  const runner = useRef<Runner | null>(null)
  const tune = useRef<number[]>([])
  const clean = useRef(0)
  const helped = useRef(false)
  const timer = useRef(0)
  useEffect(() => () => { clearTimeout(timer.current); hush() }, [])

  const phrase = () => {
    const len = level.current < 0.6 ? 3 : level.current < 0.85 ? 4 : 5
    const pool = level.current < 0.7 ? 5 : 8
    let at = 0
    const out = [60]
    while (out.length < len) {
      const d = pick(level.current < 0.6 ? [-1, 1, 1] : [-2, -1, 1, 1, 2])
      if (at + d < 0 || at + d >= pool) continue
      at += d
      out.push(WHITE[at])
    }
    return out
  }
  const arm = () => {
    const ns = tune.current
    const score: Score = { id: 'echo', title: '', beats: 4, pickup: 0, length: ns.length, bpm: 90, chords: [], notes: ns.map((midi, t) => ({ t, d: 1, midi, hand: 'R' })) }
    const r = new Runner(score, 'wait', 90)
    r.onChange = () => redraw(x => x + 1)
    r.onDone = res => {
      const ok = res.wrong === 0 && !helped.current
      if (ok) clean.current++
      level.current = Math.min(1, Math.max(0, level.current + (ok ? 0.08 : -0.08)))
      setMsg(ok ? 'Exactly right!' : 'Got there.')
      timer.current = window.setTimeout(() => void next(), 1000)
    }
    runner.current = r
  }
  const hear = () => {
    hush()
    setMsg('Listen…')
    arm()
    const end = seq(tune.current, 0.6)
    runner.current!.start(end - 0.2)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg('Your turn. It starts on middle C.'), (end - now()) * 1000)
  }
  const next = async () => {
    await wake()
    if (i + 1 >= step.rounds) {
      const q = Math.max(0.3, clean.current / step.rounds)
      recordSkill(step.skill, q)
      onDone(q)
      return
    }
    helped.current = false
    tune.current = phrase()
    setI(k => k + 1)
    hear()
  }
  useInput(e => {
    if (e.type === 'key' && e.source === 'touch') playNote(e.midi, 0, 0.5, 0.6)
    runner.current?.input(e)
  })
  useFrame(() => {
    const r = runner.current
    if (!r) return
    const n = r.wrongKeys.size
    r.update(now())
    if (n !== r.wrongKeys.size) redraw(x => x + 1)
  }, i >= 0)
  const marks = new Map<number, KeyMark>()
  const r = runner.current
  if (r) {
    r.marks.forEach((m, k) => { if (m === 'hit') marks.set(tune.current[k], { state: 'good' }) })
    for (const k of r.wrongKeys.keys()) marks.set(k, { state: 'bad' })
    if (helped.current) for (const n of r.expected(now())) marks.set(n.midi, { state: 'next', hand: 'R', label: pitchName(n.midi) })
  }
  return (
    <div className="prompt" ref={wrap}>
      <div className="ask">
        {i < 0 ? (
          <>
            <h2>{step.title}</h2>
            <p>I’ll play a few notes. Copy them on your keyboard.</p>
            <button className="btn primary" onClick={() => void next()}>Start</button>
          </>
        ) : (
          <>
            <div className="pips" aria-label={`Tune ${i + 1} of ${step.rounds}`}>{Array.from({ length: step.rounds }, (_, k) => <i key={k} className={k < i ? 'on' : ''} />)}</div>
            <button className="listen" onClick={hear}><Icon n="ear" size={44} /><span>Play again</span></button>
            <div className="beads" aria-hidden="true">{r?.marks.map((m, k) => <i key={k} className={m === 'hit' ? 'on' : ''} />)}</div>
            <p className="note" aria-live="polite">{msg}</p>
            <div className="row">
              <button className="link" onClick={() => { helped.current = true; redraw(x => x + 1) }}>Show me the next key</button>
              <button className="link" onClick={() => r?.skip(now())}>I played it</button>
            </div>
          </>
        )}
      </div>
      <Keyboard lo={60} hi={width > 700 ? 84 : 72} width={width} height={keyHeight(width)} marks={marks} names={settings.noteNames} onPress={touchKey} />
    </div>
  )
}
