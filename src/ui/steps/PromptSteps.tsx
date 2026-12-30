/** Steps that ask for one thing at a time: a key, a chord, or a note on the staff. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { nextChord } from '../../coach/adapt.ts'
import { Runner } from '../../coach/runner.ts'
import { getState, recordPair, recordSkill, useStore } from '../../coach/store.ts'
import type { Step } from '../../coach/types.ts'
import { hush, now, playChord, playNote, wake } from '../../audio/engine.ts'
import { touchKey } from '../../audio/input.ts'
import { transcribe } from '../../audio/judge.ts'
import { progressionScore, type Score } from '../../music/score.ts'
import { chord, isBlack, nameChord, pitchName, practiceVoicing, prettyChord, QUALITIES, whiteIndex } from '../../music/theory.ts'
import { useFrame, useInput, useMic, useMidi, useWidth } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { fitRange, Keyboard, keyHeight, type KeyMark } from '../Keyboard.tsx'
import { Staff } from '../Staff.tsx'

const oneNote = (midi: number): Score => ({ id: 'one', title: '', beats: 4, pickup: 0, length: 4, bpm: 60, chords: [], notes: [{ t: 0, d: 4, midi, hand: midi < 60 ? 'L' : 'R' }] })

const where = (n: number) => (n === 60 ? 'Middle C' : n < 48 ? 'Far to the left' : n < 60 ? 'Just left of middle C' : n < 72 ? 'Just right of middle C' : n < 84 ? 'One octave higher' : 'High up on the right')

interface PromptState { runner: Runner; since: number }

/** Shared engine: shows a tiny score, waits until it's played, reports how it went. */
function usePrompt(score: Score | null, onHit: (secs: number, clean: boolean) => void) {
  const st = useRef<PromptState | null>(null)
  const [flash, setFlash] = useState(false)
  const [, redraw] = useState(0)
  const cb = useRef(onHit)
  cb.current = onHit
  useEffect(() => {
    if (!score) { st.current = null; return }
    const r = new Runner(score, 'wait', 60)
    const since = now()
    r.start(since + 0.05)
    r.onChange = () => redraw(x => x + 1)
    let id = 0
    r.onDone = res => {
      setFlash(true)
      const secs = now() - since
      id = window.setTimeout(() => { setFlash(false); cb.current(secs, res.wrong === 0) }, 420)
    }
    st.current = { runner: r, since }
    redraw(x => x + 1)
    return () => clearTimeout(id)
  }, [score])
  useInput(e => {
    if (e.type === 'key' && e.source === 'touch') playNote(e.midi, 0, 0.5, 0.6)
    st.current?.runner.input(e)
  })
  const wrongAt = useRef(0)
  useFrame(() => {
    const r = st.current?.runner
    if (!r) return
    r.update(now())
    if (r.wrongKeys.size !== wrongAt.current) { wrongAt.current = r.wrongKeys.size; redraw(x => x + 1) }
  }, !!score)
  return { runner: st.current?.runner ?? null, waited: () => (st.current ? now() - st.current.since : 0), flash, skip: () => st.current?.runner.skip(now()) }
}

/** Becomes true after `secs` on the same key. */
function useAfter(key: unknown, secs: number) {
  const [on, set] = useState(false)
  useEffect(() => { set(false); const t = setTimeout(() => set(true), secs * 1000); return () => clearTimeout(t) }, [key, secs])
  return on
}

function Meter({ i, n }: { i: number; n: number }) {
  return <div className="pips" aria-label={`${i} of ${n}`}>{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? 'on' : ''} />)}</div>
}

const useListening = () => { const m = useMic(); const d = useMidi(); return m === 'on' || d }

export function FindStep({ step, onDone }: { step: Extract<Step, { k: 'find' }>; onDone: (q: number) => void }) {
  const { settings } = useStore()
  const [wrap, width] = useWidth<HTMLDivElement>()
  const order = useMemo(() => {
    const out: number[] = []
    while (out.length < step.rounds) {
      const pool = [...step.notes].sort(() => Math.random() - 0.5)
      for (const n of pool) if (out.length < step.rounds && out[out.length - 1] !== n) out.push(n)
    }
    return out
  }, [step])
  const [i, setI] = useState(0)
  const clean = useRef(0)
  const target = order[i]
  const score = useMemo(() => (target === undefined ? null : oneNote(target)), [target, i])
  const p = usePrompt(score, (_, ok) => {
    if (ok) clean.current++
    if (i + 1 < order.length) setI(i + 1)
    else { const q = clean.current / order.length; recordSkill(step.skill, q); onDone(q) }
  })
  const slow = useAfter(i, 7)
  const wrong = p.runner ? [...p.runner.wrongKeys.keys()][0] : undefined
  const [stuck, setStuck] = useState<number | null>(null)
  useEffect(() => { if (wrong !== undefined) setStuck(wrong) }, [wrong])
  useEffect(() => setStuck(null), [i])
  const range = fitRange(Math.min(...step.notes), Math.max(...step.notes), width > 700 ? 15 : 8)
  const marks = new Map<number, KeyMark>()
  if (p.flash) marks.set(target, { state: 'good', label: '✓' })
  else {
    if (slow || stuck !== null) marks.set(target, { state: 'next', hand: 'R', label: pitchName(target) })
    if (wrong !== undefined) marks.set(wrong, { state: 'bad' })
  }
  const d = stuck !== null ? whiteIndex(target) - whiteIndex(stuck) : 0
  return (
    <div className="prompt" ref={wrap}>
      <div className="ask">
        <Meter i={i} n={order.length} />
        <p className="lead">{step.title}</p>
        <h2 className="big">{pitchName(target)}</h2>
        <p className="lead">{where(target)}</p>
        <p className="note" aria-live="polite">
          {p.flash ? 'That’s it!' : stuck !== null ? (d === 0 ? `That was ${pitchName(stuck)}. So close.` : `That was ${pitchName(stuck)}. Go ${Math.abs(d)} white key${Math.abs(d) > 1 ? 's' : ''} ${d > 0 ? 'right' : 'left'}.`) : slow ? 'Look for the lit key.' : '\u00a0'}
        </p>
        <button className="link" onClick={p.skip}>I played it</button>
      </div>
      <Keyboard lo={range[0]} hi={range[1]} width={width} height={keyHeight(width)} marks={marks} names={settings.noteNames && (slow || stuck !== null)} onPress={touchKey} />
    </div>
  )
}

export function ReadStep({ step, onDone }: { step: Extract<Step, { k: 'read' }>; onDone: (q: number) => void }) {
  const [wrap, width] = useWidth<HTMLDivElement>()
  const order = useMemo(() => {
    const out: number[] = []
    while (out.length < step.rounds) { const n = step.notes[Math.floor(Math.random() * step.notes.length)]; if (n !== out[out.length - 1]) out.push(n) }
    return out
  }, [step])
  const [i, setI] = useState(0)
  const clean = useRef(0)
  const score = useMemo(() => oneNote(order[i]), [order, i])
  const p = usePrompt(score, (_, ok) => {
    if (ok) clean.current++
    if (i + 1 < order.length) setI(i + 1)
    else { const q = clean.current / order.length; recordSkill(step.skill, q); onDone(q) }
  })
  const slow = useAfter(i, 9)
  const wrong = p.runner ? [...p.runner.wrongKeys.keys()][0] : undefined
  const range = fitRange(Math.min(...step.notes), Math.max(...step.notes), width > 700 ? 14 : 8)
  const marks = new Map<number, KeyMark>()
  if (p.flash) marks.set(order[i], { state: 'good', label: '✓' })
  else {
    if (slow) marks.set(order[i], { state: 'next', hand: 'R', label: pitchName(order[i]) })
    if (wrong !== undefined) marks.set(wrong, { state: 'bad' })
  }
  return (
    <div className="prompt" ref={wrap}>
      <div className="ask">
        <Meter i={i} n={order.length} />
        <p className="lead">{step.title}</p>
        <div className="staff-card"><Staff clef={step.clef} notes={[order[i]]} /></div>
        <p className="note" aria-live="polite">{p.flash ? `Yes, ${pitchName(order[i])}!` : slow ? `This is ${pitchName(order[i])}.` : 'Middle C is the note with its own little line.'}</p>
        <button className="link" onClick={p.skip}>I played it</button>
      </div>
      <Keyboard lo={range[0]} hi={range[1]} width={width} height={keyHeight(width)} marks={marks} onPress={touchKey} />
    </div>
  )
}

export function ChordStep({ step, onDone }: { step: Extract<Step, { k: 'chords' }>; onDone: (q: number) => void }) {
  const { settings } = useStore()
  const listening = useListening()
  const [wrap, width] = useWidth<HTMLDivElement>()
  const [phase, setPhase] = useState<'ready' | 'run' | 'after'>('ready')
  const [i, setI] = useState(0)
  const [cur, setCur] = useState(step.chords[0])
  const prev = useRef<string | null>(null)
  const times = useRef<{ pair: string; secs: number }[]>([])
  const wrongs = useRef(0)
  const score = useMemo(() => (phase === 'run' ? progressionScore([cur], step.hand) : null), [phase, cur, i, step.hand])

  const p = usePrompt(score, (secs, ok) => {
    if (!ok) wrongs.current++
    if (prev.current) {
      const pair = `${prev.current}>${cur}`
      times.current.push({ pair, secs })
      recordPair(`${pair}:${step.hand}`, secs)
    }
    prev.current = cur
    if (i + 1 >= step.rounds) { setPhase('after'); return }
    // first meet every chord in order, then mix, leaning on the slow changes
    setCur(i + 1 < step.chords.length ? step.chords[i + 1] : nextChord(cur, step.chords, step.hand, getState().pairs))
    setI(i + 1)
  })
  const known = times.current.length >= step.chords.length + 1
  const stuck = useAfter(`${i}${phase}`, 3.2)
  const notes = practiceVoicing(cur, step.hand)
  const all = step.chords.flatMap(c => practiceVoicing(c, step.hand))
  const range = fitRange(Math.min(...all), Math.max(...all), width > 700 ? 14 : 8)

  const marks = new Map<number, KeyMark>()
  const sc = progressionScore([cur], step.hand)
  const show = phase !== 'run' || !known || stuck
  sc.notes.forEach((n, k) => {
    const got = p.runner && phase === 'run' && p.runner.marks[k] === 'hit'
    if (p.flash || got) marks.set(n.midi, { state: 'good', label: String(n.finger) })
    else if (show) marks.set(n.midi, { state: 'next', hand: step.hand, label: String(n.finger) })
  })
  if (p.runner && phase === 'run') for (const k of p.runner.wrongKeys.keys()) if (!notes.includes(k)) marks.set(k, { state: 'bad' })

  const avg = times.current.length ? times.current.reduce((s, x) => s + x.secs, 0) / times.current.length : 3
  const q = Math.max(0.2, Math.min(1, 1.12 - avg * 0.115 - wrongs.current * 0.02))
  const byPair = new Map<string, number[]>()
  times.current.forEach(t => byPair.set(t.pair, [...(byPair.get(t.pair) ?? []), t.secs]))
  const slow = [...byPair].map(([k, v]) => ({ k, s: v.reduce((a, b) => a + b, 0) / v.length })).sort((a, b) => b.s - a.s)[0]
  const c = chord(cur)
  const restart = () => { times.current = []; wrongs.current = 0; prev.current = null; setI(0); setCur(step.chords[0]); setPhase('run') }

  return (
    <div className="prompt" ref={wrap}>
      <div className="ask">
        {phase === 'ready' && (
          <>
            <h2>{step.title}</h2>
            <p>{step.tip ?? 'Press each chord as soon as you see it. The finger numbers fade once you know them.'}</p>
            <p className="chips"><span><i className={`sw ${step.hand}`} />{step.hand === 'L' ? 'Left hand' : 'Right hand'}</span></p>
            <div className="row">
              <button className="btn primary" onClick={() => { void wake().then(() => { hush(); restart() }) }}>Start</button>
              <button className="btn ghost" onClick={() => { void wake().then(() => { hush(); let t = now() + 0.05; for (const x of step.chords) t = playChord(practiceVoicing(x, step.hand), t, 1.1) }) }}><Icon n="ear" />Hear them</button>
            </div>
            {!listening && <p className="hint">The microphone is off, so tap the keys on screen or turn listening on above.</p>}
          </>
        )}
        {phase === 'run' && (
          <>
            <Meter i={i} n={step.rounds} />
            <h2 className={`big ${p.flash ? 'ok' : ''}`}>{prettyChord(cur)}</h2>
            <p className="lead">{QUALITIES[c.quality].label}{c.inversion ? `, ${pitchName(notes[0])} at the bottom` : ''}</p>
            <p className="note">{show ? c.pcs.map(x => pitchName(x + 60)).join('  ') : 'From memory now'}</p>
            <button className="link" onClick={p.skip}>I played it</button>
          </>
        )}
        {phase === 'after' && (
          <>
            <h2>{avg < 1.8 ? 'Quick hands!' : avg < 3 ? 'Good changes' : 'You found them all'}</h2>
            <p>{slow && slow.s > 1.8 ? `${prettyChord(slow.k.split('>')[0])} to ${prettyChord(slow.k.split('>')[1])} took longest, so it’ll come up again.` : 'Those changes are ready for real songs.'}</p>
            <dl className="result"><div><dt>Average change</dt><dd>{avg.toFixed(1)} seconds</dd></div><div><dt>Goal</dt><dd>under 2</dd></div></dl>
            <div className="row">
              <button className="btn primary" onClick={() => { recordSkill(step.skill, q); onDone(q) }}>Continue</button>
              <button className="btn ghost" onClick={restart}><Icon n="redo" />Again</button>
            </div>
          </>
        )}
      </div>
      <Keyboard lo={range[0]} hi={range[1]} width={width} height={keyHeight(width)} marks={marks} names={settings.noteNames && show} onPress={touchKey} />
    </div>
  )
}

export function FreePlay({ onClose }: { onClose: () => void }) {
  const [wrap, width] = useWidth<HTMLDivElement>()
  const [held, setHeld] = useState<{ notes: number[]; at: number }>({ notes: [], at: 0 })
  const [log, setLog] = useState<string[]>([])
  const listening = useListening()
  useInput(e => {
    let notes: number[]
    if (e.type === 'key') {
      if (e.source === 'touch') playNote(e.midi, 0, 0.8, 0.6)
      notes = e.time - held.at < 0.35 ? [...new Set([...held.notes, e.midi])] : [e.midi]
    } else {
      notes = transcribe(e.strike)
      if (!notes.length) return
    }
    setHeld({ notes, at: e.time })
    const label = nameChord(notes) ?? (notes.length === 1 ? pitchName(notes[0]) : null)
    if (label) setLog(l => (l[l.length - 1] === label ? l : [...l.slice(-7), label]))
  })
  const marks = new Map<number, KeyMark>(held.notes.map(n => [n, { state: 'on' as const, hand: n < 60 ? ('L' as const) : ('R' as const), label: isBlack(n) ? undefined : pitchName(n) }]))
  const [lo, hi] = width > 800 ? [36, 96] : width > 520 ? [48, 84] : [48, 76]
  return (
    <div className="prompt" ref={wrap}>
      <div className="ask">
        <p className="lead">Play anything. I’ll tell you what it is.</p>
        <h2 className="big">{prettyChord(log[log.length - 1] ?? '♪')}</h2>
        <p className="note">{log.slice(0, -1).map(prettyChord).join('   ') || (listening ? 'Listening' : 'Tap the keys, or turn listening on above')}</p>
        <button className="btn ghost" onClick={onClose}>Done</button>
      </div>
      <Keyboard lo={lo} hi={hi} width={width} height={keyHeight(width)} marks={marks} names onPress={touchKey} />
    </div>
  )
}
