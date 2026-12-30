import { useCallback, useEffect, useState } from 'react'
import { ensureSession, finishBlock, getState, useStore } from '../coach/store.ts'
import { resolve } from '../coach/session.ts'
import type { Block } from '../coach/types.ts'
import { loadPiano, wake } from '../audio/engine.ts'
import { startMic, startMidi, stopMic } from '../audio/input.ts'
import { Icon } from './icons.tsx'
import { Onboarding } from './Onboarding.tsx'
import { FreePlayScreen, Player } from './Player.tsx'
import { Practice, Progress, Settings, Songs, Today } from './Screens.tsx'

const TABS = [['today', 'Today'], ['practice', 'Practice'], ['songs', 'Songs'], ['progress', 'Progress']] as const
type Tab = (typeof TABS)[number][0]

const nextInSession = (after?: string): Block | null => {
  const s = getState()
  const id = s.session?.ids.find(x => !s.session!.done.includes(x) && x !== after)
  return id ? resolve(id, s) : null
}

export function App() {
  const s = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [block, setBlock] = useState<{ b: Block; inPlan: boolean; n: number } | null>(null)
  const [free, setFree] = useState(false)
  const [settings, setSettings] = useState(false)

  useEffect(() => { void startMidi() }, [])
  // a new day gets a new plan, even if the app was left open overnight
  useEffect(() => {
    if (!s.onboarded) return
    ensureSession()
    const f = () => { if (document.visibilityState === 'visible') ensureSession() }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [s.onboarded, s.session === null])

  const open = useCallback((b: Block, inPlan: boolean) => {
    // both need a tap to be allowed, and this is one
    void wake().then(() => loadPiano())
    if (getState().settings.mic) void startMic()
    setBlock(o => ({ b, inPlan, n: (o?.n ?? 0) + 1 }))
  }, [])
  const close = () => { setBlock(null); setFree(false); stopMic() }

  if (!s.onboarded) return <Onboarding />
  if (free) return <FreePlayScreen onClose={close} />
  if (block) {
    const next = block.inPlan ? nextInSession(block.b.id) : null
    return (
      <Player key={block.n} block={block.b} next={next?.title ?? null}
        onFinish={() => finishBlock(block.b.id)}
        onNext={next ? () => open(next, true) : undefined}
        onClose={close} />
    )
  }
  const planned = (b: Block) => !!s.session?.ids.includes(b.id)
  const launch = (b: Block) => open(b, planned(b))
  return (
    <div className="app">
      <nav className="tabs" aria-label="Main">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo(0, 0) }}>
            <Icon n={id} size={25} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {tab === 'today' && <Today launch={launch} openSettings={() => setSettings(true)} startSession={() => { const b = nextInSession(); if (b) open(b, true) }} />}
      {tab === 'practice' && <Practice launch={launch} freePlay={() => { void wake().then(() => loadPiano()); if (s.settings.mic) void startMic(); setFree(true) }} />}
      {tab === 'songs' && <Songs launch={launch} />}
      {tab === 'progress' && <Progress launch={launch} />}
      {settings && <Settings onClose={() => setSettings(false)} />}
    </div>
  )
}
