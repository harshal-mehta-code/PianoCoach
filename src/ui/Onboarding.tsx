import { useEffect, useMemo, useRef, useState } from 'react'
import { loadPiano, now, playNote, wake } from '../audio/engine.ts'
import { micLevel, startMic, touchKey } from '../audio/input.ts'
import { transcribe } from '../audio/judge.ts'
import { LESSONS } from '../coach/curriculum.ts'
import { Runner } from '../coach/runner.ts'
import { setState } from '../coach/store.ts'
import { updateSkill } from '../coach/adapt.ts'
import type { ScoreRef, State } from '../coach/types.ts'
import { scoreOf } from '../coach/refs.ts'
import { pitchName } from '../music/theory.ts'
import { useFrame, useInput, useMic, useMidi, useWakeLock, useWidth } from './hooks.ts'
import { Icon } from './icons.tsx'
import { fitRange, Keyboard, type KeyMark } from './Keyboard.tsx'
import { Lane } from './Lane.tsx'

type Page = 'hello' | 'install' | 'setup' | 'listen' | 'level' | 'test' | 'plan'

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Short tests; passing one skips the lessons it proves. */
const TESTS: { title: string; tip: string; ref: ScoreRef; skips: number; seeds: string[] }[] = [
  { title: 'A simple tune', tip: 'Right hand, starting on E.', ref: { type: 'text', title: 't1', bpm: 80, right: '@C4 E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:2 C4:2' }, skips: 1, seeds: ['keys', 'five:R', 'five:L', 'song:mary:0'] },
  { title: 'C scale, right hand', tip: 'Up and back down, thumb passing under.', ref: { type: 'scale', id: 'C', hands: 'R' }, skips: 2, seeds: ['scale:C:R', 'scale:C:L', 'song:ode:0', 'rhythm:0'] },
  { title: 'Four chords, left hand', tip: 'C, G, A minor, F.', ref: { type: 'prog', chords: ['C', 'G', 'Am', 'F'], hand: 'L' }, skips: 4, seeds: ['changes:C-F-G:L', 'changes:C-G-Am-F:L', 'ear:majmin', 'song:marine:0'] },
]

export function Onboarding() {
  const [page, setPage] = useState<Page>('hello')
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState(35)
  const [taste, setTaste] = useState<State['taste']>('both')
  const [passed, setPassed] = useState(0)
  useWakeLock()

  const finish = () => {
    const t = Date.now()
    setState(s => {
      const lessons = { ...s.lessons }
      let skills = { ...s.skills }
      TESTS.slice(0, passed).forEach(x => {
        LESSONS.filter(l => l.unit <= x.skips && l.id !== 'd1-rec').forEach(l => { lessons[l.id] = t })
        x.seeds.forEach(id => { skills = { ...skills, [id]: { ...updateSkill(undefined, 0.75, t), stability: 0.8 } } })
      })
      return { ...s, name: name.trim(), minutes, taste, lessons, skills, onboarded: true, session: null }
    })
    void navigator.storage?.persist?.()
  }
  const afterHello = () => setPage(isIos() && !isInstalled() ? 'install' : 'setup')

  return (
    <div className="onb">
      {page === 'hello' && (
        <form className="onb-card" onSubmit={e => { e.preventDefault(); void wake(); void loadPiano(); afterHello() }}>
          <MiniKeys />
          <h1>PianoCoach</h1>
          <p>From your first note to playing songs with both hands. I listen while you play your own keyboard, and choose what to practice next.</p>
          <label className="field">What should I call you?<input value={name} onChange={e => setName(e.target.value)} autoComplete="given-name" maxLength={30} placeholder="Your name" /></label>
          <button className="btn primary wide">Let’s start</button>
        </form>
      )}
      {page === 'install' && (
        <div className="onb-card">
          <h1>Put it on your Home Screen</h1>
          <p>Do this first. It opens full screen like an app, and your progress is saved with it. Progress made here in the browser won’t carry over.</p>
          <ol className="steps">
            <li><Icon n="share" />Tap the Share button in Safari</li>
            <li><Icon n="practice" />Choose “Add to Home Screen”</li>
            <li><Icon n="play" />Open PianoCoach from there</li>
          </ol>
          <button className="btn ghost wide" onClick={() => setPage('setup')}>Skip, use it in the browser</button>
        </div>
      )}
      {page === 'setup' && (
        <div className="onb-card">
          <h1>Set up your keyboard</h1>
          <ol className="steps num">
            <li>Press the <b>PORTABLE GRAND</b> button, so it sounds like a plain piano.</li>
            <li>Turn the volume to about halfway. Leave rhythms and auto-accompaniment off.</li>
            <li>Unplug any headphones, so I can hear the speakers.</li>
            <li>Stand this device on the music rest, facing you.</li>
          </ol>
          <button className="btn primary wide" onClick={() => setPage('listen')}>Ready</button>
        </div>
      )}
      {page === 'listen' && <Listen onOk={() => setPage('level')} />}
      {page === 'level' && (
        <div className="onb-card">
          <h1>Have you played before?</h1>
          <div className="stack">
            <button className="btn option" onClick={() => setPage('plan')}><b>Never</b><span>We’ll start from the very first note</span></button>
            <button className="btn option" onClick={() => setPage('test')}><b>A little</b><span>Play me up to three short things, and I’ll skip what you know</span></button>
          </div>
        </div>
      )}
      {page === 'test' && <Placement onDone={n => { setPassed(n); setPage('plan') }} />}
      {page === 'plan' && (
        <div className="onb-card">
          <h1>{passed ? `Great, you can skip ${passed === 3 ? 'the first four days' : passed === 2 ? 'the first two days' : 'day one'}` : 'Last thing'}</h1>
          <fieldset><legend>How long can you practice on a normal day?</legend>
            <div className="seg">{[20, 35, 50].map(m => <button key={m} type="button" className={m === minutes ? 'on' : ''} aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
          </fieldset>
          <fieldset><legend>What do you want to play?</legend>
            <div className="seg">{([['Bollywood style', 'Bollywood'], ['Pop style', 'Pop'], ['both', 'Both']] as const).map(([v, l]) => <button key={v} type="button" className={v === taste ? 'on' : ''} aria-pressed={v === taste} onClick={() => setTaste(v)}>{l}</button>)}</div>
          </fieldset>
          <button className="btn primary wide" onClick={finish}>See today’s plan</button>
        </div>
      )}
    </div>
  )
}

function MiniKeys() {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [lit, setLit] = useState<number | null>(null)
  return (
    <div className="mini" ref={ref}>
      <Keyboard lo={60} hi={76} width={w} height={110} marks={lit ? new Map([[lit, { state: 'on', hand: 'R' }]]) : undefined} onPress={n => { void wake().then(() => { void loadPiano(); playNote(n, 0, 0.8) }); setLit(n) }} />
    </div>
  )
}

function Listen({ onOk }: { onOk: () => void }) {
  const mic = useMic()
  const midi = useMidi()
  const [i, setI] = useState(0)
  const [heard, setHeard] = useState<number | null>(null)
  const [ref, width] = useWidth<HTMLDivElement>()
  const want = [60, 64, 67]
  const bar = useRef<HTMLElement>(null)
  const last = useRef(0)
  useFrame(() => { if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, Math.sqrt(micLevel()) * 2.6).toFixed(3)})` }, mic === 'on')
  const on = mic === 'on' || midi
  useInput(e => {
    if (i >= want.length || e.time < last.current + 0.25) return
    if (e.type === 'key' && e.source === 'touch') playNote(e.midi, 0, 0.6)
    const got = e.type === 'key' ? e.midi : transcribe(e.strike)[0]
    if (got === undefined) return
    last.current = e.time
    setHeard(got)
    if (got === want[i]) setI(i + 1)
  }, on)
  const ok = i >= want.length
  const target = want[Math.min(i, 2)]
  const off = heard !== null && !ok && heard !== target ? (target - heard) % 12 === 0 ? `That’s the right letter, but ${heard < target ? 'too low. Move one group to the right.' : 'too high. Move one group to the left.'}` : `I heard ${pitchName(heard)}. Try a little ${heard < target ? 'further right' : 'further left'}.` : ''
  return (
    <div className="onb-card">
      <h1>{ok ? 'I can hear you perfectly' : on ? 'Let me hear you' : 'Can I listen?'}</h1>
      {!on && (
        <>
          <p>I use the microphone to hear which keys you press. The sound is only used on this device and never sent anywhere.</p>
          <button className="btn primary wide" onClick={() => { void wake(); void startMic() }} disabled={mic === 'asking'}><Icon n="mic" />Turn on the microphone</button>
          {(mic === 'denied' || mic === 'missing') && <p className="note bad">{mic === 'denied' ? 'The microphone is blocked. On iPhone or iPad, open Settings, then Apps, Safari, Microphone, and choose Allow. Then come back and try again.' : 'I couldn’t find a microphone on this device.'}</p>}
          <button className="link" onClick={onOk}>Use on-screen keys for now</button>
        </>
      )}
      {on && (
        <>
          <p>{ok ? 'That was C, E and G. Together they make your first chord.' : i === 0 ? 'Play middle C: the third C from the left on your keyboard, just left of a pair of black keys.' : `Now ${pitchName(target)}, two white keys to the right.`}</p>
          <div className="vu big"><i ref={bar} /></div>
          <div ref={ref} className="keys-visual">
            <Keyboard lo={48} hi={76} width={width} height={120} names onPress={touchKey}
              marks={new Map<number, KeyMark>([...want.slice(0, i).map(n => [n, { state: 'good', label: '✓' }] as [number, KeyMark]), ...(ok ? [] : [[target, { state: 'next', hand: 'R', label: pitchName(target) }] as [number, KeyMark]])])} />
          </div>
          <p className="note" aria-live="polite">{off || '\u00a0'}</p>
          {ok ? <button className="btn primary wide" onClick={onOk}>Continue</button> : <button className="link" onClick={onOk}>Skip this check</button>}
        </>
      )}
    </div>
  )
}

function Placement({ onDone }: { onDone: (passed: number) => void }) {
  const [k, setK] = useState(0)
  const [ref, width] = useWidth<HTMLDivElement>()
  const [, redraw] = useState(0)
  const test = TESTS[k]
  const score = useMemo(() => scoreOf(test.ref), [test])
  const runner = useRef<Runner | null>(null)
  const began = useRef(0)
  useEffect(() => {
    const r = new Runner(score, 'wait', 80)
    r.start(now() + 0.1)
    r.onChange = () => { if (!began.current) began.current = now(); redraw(x => x + 1) }
    r.onDone = res => {
      const pace = (now() - began.current) / Math.max(1, res.total)
      const ok = res.wrong <= Math.max(2, res.total * 0.2) && pace < 2.2
      if (!ok) onDone(k)
      else if (k + 1 < TESTS.length) setK(k + 1)
      else onDone(TESTS.length)
    }
    began.current = 0
    runner.current = r
    redraw(x => x + 1)
  }, [score])
  useInput(e => { if (e.type === 'key' && e.source === 'touch') playNote(e.midi, 0, 0.5); runner.current?.input(e) })
  useFrame(() => { runner.current?.update(now()) })
  const ms = score.notes.map(n => n.midi)
  const [lo, hi] = fitRange(Math.min(...ms), Math.max(...ms), width > 700 ? 14 : 9)
  const marks = new Map<number, KeyMark>()
  for (const n of runner.current?.expected(now()) ?? []) marks.set(n.midi, { state: 'next', hand: n.hand, label: String(n.finger ?? '') })
  for (const w of runner.current?.wrongKeys.keys() ?? []) marks.set(w, { state: 'bad' })
  return (
    <div className="onb-play">
      <div className="onb-head"><h1>{test.title}</h1><p>{test.tip}</p><button className="link" onClick={() => onDone(k)}>I don’t know this one yet</button></div>
      <div className="play" ref={ref}>
        <div className="lane"><Lane score={score} lo={lo} hi={hi} width={width} height={260} beat={() => runner.current?.beatAt(now()) ?? 0} marks={() => runner.current?.marks ?? null} glide /></div>
        <Keyboard lo={lo} hi={hi} width={width} height={130} marks={marks} names onPress={touchKey} />
      </div>
    </div>
  )
}
