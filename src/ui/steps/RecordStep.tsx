import { useEffect, useRef, useState } from 'react'
import { record, saveTake } from '../../audio/recorder.ts'
import type { Step } from '../../coach/types.ts'
import { wake } from '../../audio/engine.ts'
import { Icon } from '../icons.tsx'

export function RecordStep({ step, onDone }: { step: Extract<Step, { k: 'record' }>; onDone: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'rec' | 'done' | 'no'>('ready')
  const [secs, setSecs] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [saved, setSaved] = useState(true)
  const rec = useRef<Awaited<ReturnType<typeof record>>>(null)
  useEffect(() => () => { void rec.current?.stop() }, [])
  useEffect(() => {
    if (phase !== 'rec') return
    const t = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => { if (secs >= 180) void stop() }, [secs])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const start = async () => {
    await wake()
    const r = await record()
    if (!r) { setPhase('no'); return }
    rec.current = r
    setSecs(0)
    setPhase('rec')
  }
  const stop = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    const out = await r.stop()
    const at = Date.now()
    setSaved(await saveTake({ id: at, title: step.title.replace(/^Record /, ''), at, ...out }).then(() => true, () => false))
    setUrl(URL.createObjectURL(out.blob))
    setPhase('done')
  }
  return (
    <div className="teach">
      <div className="teach-body">
        <h2>{phase === 'done' ? (saved ? 'Saved' : 'Here it is') : step.title}</h2>
        <p>{phase === 'done' ? (saved ? 'It’s under Progress whenever you want to hear it.' : 'This device is out of space, so it couldn’t be kept.') : phase === 'no' ? 'I need the microphone for this. You can turn it on in your browser’s settings, or skip for now.' : step.body}</p>
        {phase === 'rec' && <p className="timer" aria-live="off">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</p>}
        {url && phase === 'done' && <audio controls src={url} />}
        <div className="row">
          {phase === 'ready' && <button className="btn primary" onClick={() => void start()}><Icon n="mic" />Record</button>}
          {phase === 'rec' && <button className="btn stop" onClick={() => void stop()}><Icon n="stop" />Stop</button>}
          {phase === 'done' && <button className="btn primary" onClick={onDone}>Continue</button>}
          {phase === 'done' && <button className="btn ghost" onClick={() => void start()}><Icon n="redo" />Another take</button>}
          {(phase === 'ready' || phase === 'no') && <button className="btn ghost" onClick={onDone}>Skip</button>}
        </div>
      </div>
    </div>
  )
}
