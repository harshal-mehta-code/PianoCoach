import { useEffect, useMemo, useRef, useState } from 'react'
import { strength } from '../coach/adapt.ts'
import { CATEGORIES, drill, EAR_NAMES, LESSONS, RHYTHMS, skillInfo, UNITS } from '../coach/curriculum.ts'
import { currentUnit, dayKey, resolve, streak } from '../coach/session.ts'
import { exportData, extendSession, importData, resetAll, setSetting, setState, useStore } from '../coach/store.ts'
import type { Block, EarGame, State, Step } from '../coach/types.ts'
import { hush, loadPiano, playNote, playScore, wake } from '../audio/engine.ts'
import { deleteTake, takes, type Take } from '../audio/recorder.ts'
import { guessMelody, readMidi, simplify, type MidiSong } from '../music/midifile.ts'
import { CHORD_SETS, LEVELS, SONGS, songScore, type Song } from '../music/songs.ts'
import { prettyChord, SCALES } from '../music/theory.ts'
import { useWidth } from './hooks.ts'
import { Icon } from './icons.tsx'
import { Keyboard } from './Keyboard.tsx'

export type Launch = (b: Block) => void

const oneOff = (title: string, steps: Step[]): Block => ({ id: `extra/${title}`, kind: 'lesson', title, why: '', mins: 5, steps })

/* ---------------- Today ---------------- */

export function Today({ launch, startSession, openSettings }: { launch: Launch; startSession: () => void; openSettings: () => void }) {
  const s = useStore()
  const [ref, w] = useWidth<HTMLDivElement>()
  const [lit, setLit] = useState<number | null>(null)
  const unit = currentUnit(s)
  const ses = s.session
  const blocks = useMemo(() => (ses?.ids ?? []).map(id => resolve(id, s)).filter((b): b is Block => !!b), [ses, s.skills])
  const done = ses?.done ?? []
  const next = blocks.find(b => !done.includes(b.id))
  const left = blocks.filter(b => !done.includes(b.id)).reduce((m, b) => m + b.mins, 0)
  const run = streak(s.days, Date.now())
  const courseDone = LESSONS.every(l => s.lessons[l.id])
  const hour = new Date().getHours()
  const hello = `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${s.name ? `, ${s.name}` : ''}`
  return (
    <main className="screen today">
      <section className="hero">
        <div className="hero-top">
          <p>{hello}</p>
          <button className="icon" onClick={openSettings} aria-label="Settings"><Icon n="gear" /></button>
        </div>
        <h1>{courseDone ? 'Your daily practice' : unit.n <= 7 ? `Day ${unit.n}: ${unit.title}` : unit.title}</h1>
        <p className="goal">{next ? (courseDone ? 'Reviews and songs, picked for you' : unit.goal) : 'All done for today. Rest is when it sinks in.'}</p>
        <div className="hero-act">
          {next
            ? <button className="btn start" onClick={startSession}><Icon n="play" size={26} />{done.length ? 'Continue' : 'Start'}</button>
            : <button className="btn start" onClick={extendSession}>Keep going</button>}
          <span>{next ? `${left} min${done.length ? ' left' : ''}` : ''}{run > 1 ? `${next ? ', ' : ''}${run}-day streak` : ''}</span>
        </div>
        <div className="hero-keys" ref={ref}>
          <Keyboard lo={48} hi={w > 900 ? 88 : w > 600 ? 76 : 71} width={w} height={w > 600 ? 128 : 104} marks={lit ? new Map([[lit, { state: 'on', hand: 'R' }]]) : undefined}
            onPress={n => { void wake().then(() => { void loadPiano(); playNote(n, 0, 0.9) }); setLit(n) }} />
        </div>
      </section>
      <section className="plan">
        <h2>Today’s plan</h2>
        <ol>
          {blocks.map(b => {
            const d = done.includes(b.id)
            return (
              <li key={b.id}>
                <button className={`item ${d ? 'done' : ''} ${b === next ? 'next' : ''}`} onClick={() => launch(b)}>
                  <span className="mark">{d ? <Icon n="check" size={18} /> : null}</span>
                  <span className="txt"><b>{b.title}</b><small>{b.why}</small></span>
                  <span className="mins">{b.mins} min</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>
    </main>
  )
}

/* ---------------- Practice ---------------- */

export function Practice({ launch, freePlay }: { launch: Launch; freePlay: () => void }) {
  const s = useStore()
  const [hand, setHand] = useState<'R' | 'L' | 'LR'>('R')
  const go = (skill: string) => { const st = drill(skill, s); if (st) launch(oneOff(skillInfo(skill).name, [st])) }
  const chords = ['C-F-G', 'C-G-Am-F', 'G-Em-C-D', 'Am-Dm-E', 'Em-Am-D-Bm-C', 'Cmaj7-Am7-Dm7-G7', 'C-Csus4-Csus2']
  return (
    <main className="screen">
      <h1>Practice</h1>
      <button className="free" onClick={freePlay}><span><b>Free play</b><small>Play anything and see the note or chord name</small></span><Icon n="next" /></button>
      <section>
        <div className="sec-head"><h2>Scales</h2><div className="seg small">{(['L', 'R', 'LR'] as const).map(h => <button key={h} aria-pressed={h === hand} className={h === hand ? 'on' : ''} onClick={() => setHand(h)}>{h === 'LR' ? 'Both' : h === 'L' ? 'Left' : 'Right'}</button>)}</div></div>
        <div className="tiles">{Object.values(SCALES).map(x => <Tile key={x.id} title={x.name} sub={speed(s, `scale:${x.id}:${hand}`)} v={strength(s.skills[`scale:${x.id}:${hand}`], Date.now())} onClick={() => go(`scale:${x.id}:${hand}`)} />)}</div>
      </section>
      <section>
        <div className="sec-head"><h2>Chord changes</h2></div>
        <div className="tiles">{chords.map(c => <Tile key={c} title={c.split('-').map(prettyChord).join('  ')} sub="Left hand" v={strength(s.skills[`changes:${c}:L`], Date.now())} onClick={() => go(`changes:${c}:L`)} />)}</div>
      </section>
      <section>
        <div className="sec-head"><h2>Ear training</h2></div>
        <div className="tiles">{(Object.keys(EAR_NAMES) as EarGame[]).map(g => <Tile key={g} title={EAR_NAMES[g]} v={strength(s.skills[`ear:${g}`], Date.now())} onClick={() => go(`ear:${g}`)} />)}</div>
      </section>
      <section>
        <div className="sec-head"><h2>Rhythm</h2></div>
        <div className="tiles">{RHYTHMS.map((r, i) => <Tile key={i} title={r.name} v={strength(s.skills[`rhythm:${i}`], Date.now())} onClick={() => { const st: Step = { k: 'rhythm', title: r.name, tip: r.say, pattern: r.pattern, bpm: Math.max(72, s.skills[`rhythm:${i}`]?.bpm ?? 0), skill: `rhythm:${i}` }; launch(oneOff(r.name, [st])) }} />)}</div>
      </section>
      <section>
        <div className="sec-head"><h2>Reading</h2></div>
        <div className="tiles">
          <Tile title="Treble clef" sub="Right-hand notes" v={strength(s.skills['read:treble'], Date.now())} onClick={() => go('read:treble')} />
          <Tile title="Bass clef" sub="Left-hand notes" v={strength(s.skills['read:bass'], Date.now())} onClick={() => launch(oneOff('Bass clef', [
            { k: 'teach', title: 'The left hand’s staff', body: 'This sign marks the lower staff. The second line from the top is F, just below middle C.', visual: { type: 'staff', clef: 'bass', notes: [48, 50, 52, 53, 55], labels: true } },
            { k: 'read', title: 'See it, play it', clef: 'bass', notes: [48, 50, 52, 53, 55], rounds: 8, skill: 'read:bass' }]))} />
        </div>
      </section>
    </main>
  )
}
const speed = (s: State, id: string) => (s.skills[id]?.bpm ? `${s.skills[id].bpm} bpm` : undefined)

function Tile({ title, sub, v, onClick }: { title: string; sub?: string; v: number; onClick: () => void }) {
  return (
    <button className="tile" onClick={onClick}>
      <b>{title}</b>
      <small>{sub ?? '\u00a0'}</small>
      <Bar v={v} label={`${title}: ${word(v)}`} />
    </button>
  )
}
const word = (v: number) => (v === 0 ? 'Not started' : v < 0.55 ? 'Shaky' : v < 0.75 ? 'Getting there' : v < 0.88 ? 'Solid' : 'Second nature')
const Bar = ({ v, label }: { v: number; label: string }) => <span className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} title={label}><i style={{ width: `${v * 100}%` }} /></span>

/* ---------------- Songs ---------------- */

export function Songs({ launch }: { launch: Launch }) {
  const s = useStore()
  const [open, setOpen] = useState<Song | null>(null)
  const [mine, setMine] = useState<string | null>(null)
  const [file, setFile] = useState<{ name: string; song: MidiSong } | null>(null)
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const order: Song['style'][] = s.taste === 'Pop style' ? ['Pop style', 'Bollywood style', 'Classic'] : ['Bollywood style', 'Pop style', 'Classic']
  const imp = s.imports.find(i => i.id === mine)
  return (
    <main className="screen">
      <h1>Songs</h1>
      <p className="intro">Each song grows with you: start with the melody, then add bass notes, full chords and a flowing left hand.</p>
      {order.map(style => (
        <section key={style}>
          <div className="sec-head"><h2>{style}</h2></div>
          <ul className="songs">
            {SONGS.filter(x => x.style === style).sort((a, b) => a.level - b.level).map(x => (
              <li key={x.id}><button onClick={() => setOpen(x)}>
                <span className="txt"><b>{x.title}</b><small>{x.by}</small></span>
                <Levels s={s} id={x.id} />
              </button></li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <div className="sec-head"><h2>Chord sets for real songs</h2></div>
        <p className="intro">Learn a set of chords, then play along with the recordings. If it sounds off, use your keyboard’s TRANSPOSE button to match the singer’s key.</p>
        <div className="sets">
          {CHORD_SETS.map(c => (
            <article key={c.id} className="set">
              <h3>{c.chords.map(prettyChord).join('  ')}</h3>
              <p>{c.title}. {c.exact}</p>
              <ul>{c.songs.map(x => <li key={x.name}><b>{x.name}</b> <span>{x.by}</span></li>)}</ul>
              <button className="btn soft" onClick={() => launch(oneOff(c.title, [
                { k: 'chords', title: 'Learn the shapes', chords: c.chords, hand: 'L', rounds: c.chords.length * 3, skill: `changes:${c.chords.join('-')}:L` },
                { k: 'play', title: c.title, tip: 'Hold each chord for four beats.', ref: { type: 'prog', chords: c.chords, hand: 'L', smooth: true, repeat: 2 }, start: 56, goal: 80, skill: `loop:${c.chords.join('-')}:L` },
              ]))}>Practice these</button>
            </article>
          ))}
        </div>
      </section>
      <section>
        <div className="sec-head"><h2>Your own songs</h2></div>
        <p className="intro">Add a MIDI file (.mid) of any song you like. I’ll pull out the melody and a simple left hand.</p>
        {s.imports.length > 0 && <ul className="songs">{s.imports.map(i => <li key={i.id}><button onClick={() => setMine(i.id)}><span className="txt"><b>{i.title}</b><small>{Math.ceil(Math.max(...i.notes.map(n => n[0] + n[1])) / i.beats)} bars</small></span><Icon n="next" /></button></li>)}</ul>}
        <button className="btn soft" onClick={() => input.current?.click()}><Icon n="file" />Add a MIDI file</button>
        <input ref={input} type="file" accept=".mid,.midi,audio/midi,audio/x-midi" hidden onChange={async e => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setErr('')
          try { setFile({ name: f.name.replace(/\.midi?$/i, '').replace(/[_-]+/g, ' ').trim() || 'My song', song: readMidi(await f.arrayBuffer()) }) } catch { setErr('I couldn’t read that file. Make sure it ends in .mid and isn’t an audio recording.') }
        }} />
        {err && <p className="note bad" role="alert">{err}</p>}
      </section>
      {open && <SongSheet song={open} s={s} launch={launch} onClose={() => setOpen(null)} />}
      {file && <ImportSheet file={file} onClose={() => setFile(null)} />}
      {imp && (
        <Sheet title={imp.title} onClose={() => setMine(null)}>
          <p>Pick a part. Learn one, then move on to the next.</p>
          <div className="parts">
            {Array.from({ length: Math.ceil(Math.max(...imp.notes.map(n => n[0] + n[1])) / imp.beats / 8) }, (_, k) => (
              <div key={k} className="part"><b>Bars {k * 8 + 1}–{k * 8 + 8}</b>
                {(['R', 'LR'] as const).map(h => <button key={h} className="btn soft" onClick={() => {
                  const bars: [number, number] = [k * 8, k * 8 + 7]
                  const has = imp.notes.some(n => n[0] >= bars[0] * imp.beats && n[0] < (bars[1] + 1) * imp.beats && n[3] === 0)
                  if (!has) return
                  launch(oneOff(imp.title, [{ k: 'play', title: imp.title, tip: h === 'R' ? 'Right hand only' : 'Both hands', ref: { type: 'import', id: imp.id }, bars, hands: h, start: Math.round(imp.bpm * 0.5), goal: Math.round(imp.bpm * 0.85), skill: `song:${imp.id}:${h === 'R' ? 0 : 1}` }]))
                }}>{h === 'R' ? 'Melody' : 'Both hands'}</button>)}
              </div>
            ))}
          </div>
          <button className="link danger" onClick={() => { setMine(null); setState(x => ({ ...x, imports: x.imports.filter(i => i.id !== imp.id) })) }}>Remove this song</button>
        </Sheet>
      )}
    </main>
  )
}

const levelScore = (s: State, id: string, l: number) => s.skills[`song:${id}:${l}`]?.score ?? 0
const Levels = ({ s, id }: { s: State; id: string }) => {
  const n = LEVELS.filter((_, l) => levelScore(s, id, l) >= 0.8).length
  return <span className="lv" aria-label={`${n} of 4 versions learned`}>{LEVELS.map((_, l) => <i key={l} className={levelScore(s, id, l) >= 0.8 ? 'on' : levelScore(s, id, l) > 0 ? 'half' : ''} />)}</span>
}

function SongSheet({ song, s, launch, onClose }: { song: Song; s: State; launch: Launch; onClose: () => void }) {
  const lead = LEVELS.findIndex((_, l) => levelScore(s, song.id, l) < 0.8)
  const [lv, setLv] = useState(Math.max(0, lead))
  const [playing, setPlaying] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => { clearTimeout(timer.current); hush() }, [])
  const hear = async () => {
    clearTimeout(timer.current)
    if (playing) { hush(); setPlaying(false); return }
    await wake()
    await loadPiano()
    const p = playScore(songScore(song.id, lv), song.bpm)
    setPlaying(true)
    timer.current = window.setTimeout(() => setPlaying(false), p.secs * 1000)
  }
  return (
    <Sheet title={song.title} onClose={onClose}>
      <p>{song.blurb}</p>
      <div className="stack">
        {LEVELS.map((l, i) => (
          <button key={l.name} aria-pressed={i === lv} className={`btn option ${i === lv ? 'on' : ''}`} onClick={() => { hush(); setPlaying(false); setLv(i) }}>
            <b>{l.name}</b><span>{l.hint}</span>{levelScore(s, song.id, i) >= 0.8 && <Icon n="check" />}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="btn primary" onClick={() => { const st = drill(`song:${song.id}:${lv}`, s); if (st) launch(oneOff(song.title, [st])) }}>Learn it</button>
        <button className="btn ghost" onClick={() => void hear()}><Icon n={playing ? 'stop' : 'ear'} />{playing ? 'Stop' : 'Hear it'}</button>
      </div>
    </Sheet>
  )
}

function ImportSheet({ file, onClose }: { file: { name: string; song: MidiSong }; onClose: () => void }) {
  const [title, setTitle] = useState(file.name)
  const [mel, setMel] = useState(() => guessMelody(file.song))
  const [easy, setEasy] = useState(true)
  const [err, setErr] = useState('')
  const made = useMemo(() => simplify(file.song, mel, easy), [file, mel, easy])
  useEffect(() => () => hush(), [])
  return (
    <Sheet title="Add this song" onClose={onClose}>
      <label className="field">Name<input value={title} maxLength={60} onChange={e => setTitle(e.target.value)} /></label>
      {file.song.tracks.length > 1 && (
        <label className="field">Which part is the melody?
          <select value={mel} onChange={e => { hush(); setMel(+e.target.value) }}>{file.song.tracks.map((t, i) => <option key={i} value={i}>{t.name.trim() || `Part ${i + 1}`} ({t.notes.length} notes)</option>)}</select>
        </label>
      )}
      <label className="check"><input type="checkbox" checked={easy} onChange={e => setEasy(e.target.checked)} />Move it to the easiest key (mostly white keys)</label>
      {err && <p className="note bad" role="alert">{err}</p>}
      <div className="row">
        <button className="btn primary" onClick={() => {
          if (!made.notes.some(n => n[3] === 0)) { setErr('There’s no melody in that part. Try another one.'); return }
          const id = `my${Date.now().toString(36)}`
          setState(s => ({ ...s, imports: [...s.imports, { id, title: title.trim() || 'My song', ...made }] }))
          onClose()
        }}>Add song</button>
        <button className="btn ghost" onClick={async () => {
          await wake()
          hush()
          const notes = made.notes.filter(n => n[0] < 32).map(([t, d, midi, h]) => ({ t, d, midi, hand: h ? ('L' as const) : ('R' as const) }))
          playScore({ id: 'x', title: '', beats: made.beats, pickup: 0, length: 32, bpm: made.bpm, notes, chords: [] })
        }}><Icon n="ear" />Hear the start</button>
      </div>
    </Sheet>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} className="modal" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
      <div className="modal-in">
        <div className="modal-head"><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><Icon n="close" /></button></div>
        {children}
      </div>
    </dialog>
  )
}

/* ---------------- Progress ---------------- */

export function Progress({ launch }: { launch: Launch }) {
  const s = useStore()
  const now = Date.now()
  const [list, setList] = useState<Take[]>([])
  useEffect(() => { takes().then(setList).catch(() => {}) }, [])
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now); d.setDate(d.getDate() - 6 + i)
    return { d, mins: Math.round((s.days[dayKey(d.getTime())] ?? 0) / 60) }
  })
  const total = Object.values(s.days).reduce((a, b) => a + b, 0) / 60
  const max = Math.max(s.minutes, ...week.map(w => w.mins))
  const skills = Object.entries(s.skills).map(([id, st]) => ({ id, v: strength(st, now), ...skillInfo(id), bpm: st.bpm })).filter(x => !/^song:my/.test(x.id))
  const learned = SONGS.filter(x => LEVELS.some((_, l) => levelScore(s, x.id, l) >= 0.8)).length
  const weakest = [...skills].filter(x => x.cat !== 'Basics').sort((a, b) => a.v - b.v).slice(0, 3).filter(x => x.v < 0.8)
  const unit = currentUnit(s).n
  return (
    <main className="screen">
      <h1>Progress</h1>
      <div className="stats">
        <div><dd>{streak(s.days, now)}</dd><dt>day streak</dt></div>
        <div><dd>{total < 90 ? Math.round(total) : (total / 60).toFixed(1)}</dd><dt>{total < 90 ? 'minutes played' : 'hours played'}</dt></div>
        <div><dd>{learned}</dd><dt>{learned === 1 ? 'song learned' : 'songs learned'}</dt></div>
      </div>
      {total >= 1 && <section>
        <div className="sec-head"><h2>This week</h2><small>Minutes a day, goal {s.minutes}</small></div>
        <div className="week">
          {week.map(({ d, mins }) => (
            <div key={d.getTime()} title={`${d.toLocaleDateString(undefined, { weekday: 'long' })}: ${mins} minutes`}>
              <span className="num">{mins || ''}</span>
              <span className="col"><i style={{ height: mins ? `${Math.max(4, (mins / max) * 100)}%` : 0 }} /></span>
              <span>{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            </div>
          ))}
        </div>
      </section>}
      {weakest.length > 0 && (
        <section>
          <div className="sec-head"><h2>Worth another look</h2></div>
          <ul className="songs">{weakest.map(x => <li key={x.id}><button onClick={() => { const st = drill(x.id, s); if (st) launch(oneOff(x.name, [st])) }}><span className="txt"><b>{x.name}</b><small>{word(x.v)}</small></span><Icon n="next" /></button></li>)}</ul>
        </section>
      )}
      <section>
        <div className="sec-head"><h2>Skills</h2></div>
        {skills.length === 0 && <p className="intro">Finish your first lesson and your skills will show up here.</p>}
        {CATEGORIES.map(c => {
          const xs = skills.filter(x => x.cat === c)
          if (!xs.length) return null
          const v = xs.reduce((a, x) => a + x.v, 0) / xs.length
          return (
            <details key={c} className="skill">
              <summary><b>{c}</b><Bar v={v} label={`${c}: ${word(v)}`} /><small>{word(v)}</small></summary>
              <ul>{xs.map(x => <li key={x.id}><span>{x.name}</span><small>{x.bpm ? `${x.bpm} bpm` : ''}</small><Bar v={x.v} label={word(x.v)} /></li>)}</ul>
            </details>
          )
        })}
      </section>
      <section>
        <div className="sec-head"><h2>Your recordings</h2></div>
        {list.length === 0 && <p className="intro">Your Day 1 recording will be here, ready to compare with the recital.</p>}
        <ul className="takes">{list.map(t => <TakeRow key={t.id} t={t} onDelete={() => { void deleteTake(t.id).then(() => setList(l => l.filter(x => x.id !== t.id))) }} />)}</ul>
      </section>
      <section>
        <div className="sec-head"><h2>The road ahead</h2></div>
        <ol className="road">{UNITS.map(u => {
          const ls = LESSONS.filter(l => l.unit === u.n), n = ls.filter(l => s.lessons[l.id]).length
          return <li key={u.n} className={n === ls.length ? 'done' : u.n === unit ? 'now' : ''}><details><summary><span className="mark">{n === ls.length ? <Icon n="check" size={16} /> : u.n}</span><span className="txt"><b>{u.title}</b><small>{u.goal}</small></span></summary>
            <ul>{ls.map(l => <li key={l.id}><button onClick={() => launch({ id: `lesson/${l.id}`, kind: 'lesson', title: l.title, why: l.why, mins: l.mins, steps: l.steps })}>{l.title}{s.lessons[l.id] ? <Icon n="check" size={16} /> : null}</button></li>)}</ul></details></li>
        })}</ol>
      </section>
    </main>
  )
}

function TakeRow({ t, onDelete }: { t: Take; onDelete: () => void }) {
  const url = useMemo(() => URL.createObjectURL(t.blob), [t])
  const [sure, setSure] = useState(false)
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <li><div><b>{t.title}</b><small>{new Date(t.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</small></div><audio controls preload="metadata" src={url} />
      {sure ? <button className="link danger" onClick={onDelete}>Delete it</button> : <button className="icon" aria-label={`Delete ${t.title}`} onClick={() => setSure(true)}><Icon n="trash" size={18} /></button>}</li>
  )
}

/* ---------------- Settings ---------------- */

export function Settings({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const save = async () => {
    const f = new File([exportData()], 'pianocoach-progress.json', { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return }
    } catch (e) { if ((e as DOMException).name === 'AbortError') return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f)
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const Toggle = ({ k, label, sub }: { k: 'mic' | 'noteNames' | 'tick'; label: string; sub: string }) => (
    <label className="check big"><span><b>{label}</b><small>{sub}</small></span><input type="checkbox" role="switch" checked={s.settings[k]} onChange={e => setSetting({ [k]: e.target.checked })} /></label>
  )
  return (
    <Sheet title="Settings" onClose={onClose}>
      <label className="field">Name<input value={s.name} maxLength={30} onChange={e => setState(x => ({ ...x, name: e.target.value }))} /></label>
      <fieldset><legend>Daily practice</legend><div className="seg">{[20, 35, 50].map(m => <button key={m} className={m === s.minutes ? 'on' : ''} aria-pressed={m === s.minutes} onClick={() => setState(x => ({ ...x, minutes: m }))}>{m} min</button>)}</div><small className="sub">Changes tomorrow’s plan.</small></fieldset>
      <fieldset><legend>Music you like</legend><div className="seg">{([['Bollywood style', 'Bollywood'], ['Pop style', 'Pop'], ['both', 'Both']] as const).map(([v, l]) => <button key={v} className={v === s.taste ? 'on' : ''} aria-pressed={v === s.taste} onClick={() => setState(x => ({ ...x, taste: v }))}>{l}</button>)}</div></fieldset>
      <Toggle k="mic" label="Listen with the microphone" sub="Sound stays on this device" />
      <Toggle k="noteNames" label="Letters on the keys" sub="Turn off once you know them" />
      <Toggle k="tick" label="Metronome while playing" sub="A quiet, high tick" />
      <h3>Move or back up your progress</h3>
      <p>Progress lives on this device. Save a file to keep it safe, or open it on another iPhone or iPad. Voice recordings aren’t included.</p>
      <div className="row"><button className="btn soft" onClick={() => void save()}>Save a file</button><button className="btn soft" onClick={() => file.current?.click()}>Open a file</button></div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setMsg(importData(await f.text()) ? 'Progress loaded.' : 'That isn’t a PianoCoach file.') }} />
      {msg && <p className="note" role="status">{msg}</p>}
      <h3>Start over</h3>
      {sure ? <div className="row"><button className="btn stop" onClick={() => { resetAll(); onClose() }}>Erase my progress</button><button className="btn ghost" onClick={() => setSure(false)}>Cancel</button></div> : <button className="link danger" onClick={() => setSure(true)}>Erase all progress</button>}
      <p className="credits">Piano sound: Salamander Grand Piano by Alexander Holm (CC BY 3.0), shortened. Music symbols: Bravura (SIL OFL). Song names belong to their owners. Chord sets are simplified and contain no lyrics or melodies.</p>
    </Sheet>
  )
}

