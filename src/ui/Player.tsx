import { useCallback, useEffect, useRef, useState } from 'react'
import { addPractice } from '../coach/store.ts'
import type { Block, Step } from '../coach/types.ts'
import { cheer, hush } from '../audio/engine.ts'
import { micLevel, startMic, stopMic } from '../audio/input.ts'
import { useFrame, useMic, useMidi, useWakeLock } from './hooks.ts'
import { Icon } from './icons.tsx'
import { EarStep } from './steps/EarStep.tsx'
import { PlayStep } from './steps/PlayStep.tsx'
import { ChordStep, FindStep, FreePlay, ReadStep } from './steps/PromptSteps.tsx'
import { RecordStep } from './steps/RecordStep.tsx'
import { RhythmStep } from './steps/RhythmStep.tsx'
import { TeachStep } from './steps/TeachStep.tsx'

/** Seconds of real activity, not of the app lying open. */
function usePracticeClock() {
  const last = useRef(Date.now())
  const spent = useRef(0)
  useEffect(() => {
    const bump = () => { last.current = Date.now() }
    let prev = Date.now()
    const id = setInterval(() => {
      const t = Date.now()
      if (micLevel() > 0.01) bump()
      if (document.visibilityState === 'visible' && t - last.current < 45000) spent.current += Math.min(2, (t - prev) / 1000)
      prev = t
      if (spent.current >= 15) { addPractice(spent.current); spent.current = 0 }
    }, 1000)
    window.addEventListener('pointerdown', bump)
    return () => {
      clearInterval(id)
      window.removeEventListener('pointerdown', bump)
      if (spent.current > 2) addPractice(spent.current)
    }
  }, [])
}

export function MicChip() {
  const mic = useMic()
  const midi = useMidi()
  const bar = useRef<HTMLElement>(null)
  useFrame(() => { if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, Math.sqrt(micLevel()) * 2.6).toFixed(3)})` }, mic === 'on')
  if (midi) return <span className="mic on">Keyboard connected</span>
  if (mic === 'on') return <button className="mic on" onClick={stopMic} aria-label="Listening. Tap to turn the microphone off."><Icon n="mic" size={17} /><span className="vu"><i ref={bar} /></span></button>
  return (
    <button className="mic off" onClick={() => void startMic()}>
      <Icon n="mic" size={17} />{mic === 'asking' ? 'Allow the mic' : mic === 'denied' ? 'Mic blocked' : mic === 'missing' ? 'No mic found' : 'Turn on listening'}
    </button>
  )
}

function StepView({ step, onDone }: { step: Step; onDone: () => void }) {
  switch (step.k) {
    case 'teach': return <TeachStep step={step} onDone={onDone} />
    case 'find': return <FindStep step={step} onDone={onDone} />
    case 'play': return <PlayStep step={step} onDone={onDone} />
    case 'chords': return <ChordStep step={step} onDone={onDone} />
    case 'ear': return <EarStep step={step} onDone={onDone} />
    case 'rhythm': return <RhythmStep step={step} onDone={onDone} />
    case 'read': return <ReadStep step={step} onDone={onDone} />
    case 'record': return <RecordStep step={step} onDone={onDone} />
  }
}

interface Props {
  block: Block
  /** Title of what follows, if there is something. */
  next?: string | null
  onFinish: () => void
  onNext?: () => void
  onClose: () => void
}

export function Player({ block, next, onFinish, onNext, onClose }: Props) {
  const [i, setI] = useState(0)
  const [over, setOver] = useState(false)
  const mic = useMic()
  useWakeLock()
  usePracticeClock()
  useEffect(() => () => hush(), [])
  const advance = useCallback(() => {
    if (i + 1 < block.steps.length) { setI(i + 1); return }
    onFinish()
    cheer(true)
    setOver(true)
  }, [i, block, onFinish])
  const step = block.steps[i]
  return (
    <div className="player">
      <header className="bar">
        <button className="icon" onClick={onClose} aria-label="Leave this lesson"><Icon n="close" /></button>
        <div className="segs" role="progressbar" aria-valuemin={0} aria-valuemax={block.steps.length} aria-valuenow={over ? block.steps.length : i} aria-label={block.title}>
          {block.steps.map((_, k) => <i key={k} className={over || k < i ? 'done' : k === i ? 'now' : ''} />)}
        </div>
        <MicChip />
      </header>
      {mic === 'denied' && !over && <p className="banner">The microphone is blocked. On iPhone or iPad, open Settings, then Apps, Safari, Microphone, and choose Allow. You can still tap the keys on screen.</p>}
      {over ? (
        <div className="teach">
          <div className="teach-body">
            <span className="tickmark"><Icon n="check" size={44} /></span>
            <h2>{block.title}: done</h2>
            <p>{next ? `Up next: ${next}. Shake out your hands first.` : 'That’s everything in this set. Little and often is what makes it stick.'}</p>
            <div className="row">
              {next && onNext ? <button className="btn primary" onClick={onNext}>Keep going</button> : <button className="btn primary" onClick={onClose}>Finish</button>}
              {next && <button className="btn ghost" onClick={onClose}>Take a break</button>}
            </div>
          </div>
        </div>
      ) : (
        <StepView key={i} step={step} onDone={advance} />
      )}
    </div>
  )
}

export function FreePlayScreen({ onClose }: { onClose: () => void }) {
  useWakeLock()
  usePracticeClock()
  return (
    <div className="player">
      <header className="bar">
        <button className="icon" onClick={onClose} aria-label="Close"><Icon n="close" /></button>
        <div className="segs" />
        <MicChip />
      </header>
      <FreePlay onClose={onClose} />
    </div>
  )
}
