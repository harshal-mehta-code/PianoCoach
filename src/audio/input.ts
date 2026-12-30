/** Everything he can play into the app: microphone, MIDI if the browser has it, on-screen keys. */
import { audio, setSessionType, wake, wasNoisy } from './engine.ts'
import { Detector, type Strike } from './detector.ts'

export type InputEvent =
  | { type: 'strike'; time: number; strike: Strike }
  | { type: 'key'; time: number; midi: number; source: 'midi' | 'touch' }

export type MicState = 'off' | 'asking' | 'on' | 'denied' | 'missing' | 'lost'

const subs = new Set<(e: InputEvent) => void>()
const stateSubs = new Set<() => void>()
let mic: MicState = 'off'
let stream: MediaStream | null = null
let node: AudioWorkletNode | null = null
let source: MediaStreamAudioSourceNode | null = null
let detector: Detector | null = null
let midiOn = false

const setMic = (s: MicState) => { mic = s; stateSubs.forEach(f => f()) }
export const micState = () => mic
export const hasMidi = () => midiOn
export const micLevel = () => (mic === 'on' && detector ? detector.level : 0)
export const micStream = () => stream
export const subscribeState = (f: () => void) => { stateSubs.add(f); return () => { stateSubs.delete(f) } }

export function onInput(f: (e: InputEvent) => void) {
  subs.add(f)
  return () => { subs.delete(f) }
}
const emit = (e: InputEvent) => subs.forEach(f => f(e))
export const touchKey = (midi: number) => emit({ type: 'key', time: audio().currentTime, midi, source: 'touch' })

let starting: Promise<boolean> | null = null
export function startMic(): Promise<boolean> {
  if (mic === 'on') return Promise.resolve(true)
  starting ??= openMic().finally(() => { starting = null })
  return starting
}

async function openMic(): Promise<boolean> {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') { setMic('missing'); return false }
  setMic('asking')
  try {
    setSessionType('play-and-record')
    // Voice processing would "clean away" the piano, so ask for the raw signal.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    })
  } catch (e) {
    setSessionType('playback')
    setMic((e as DOMException).name === 'NotFoundError' ? 'missing' : 'denied')
    return false
  }
  try {
    await wake()
    const c = audio()
    await c.audioWorklet.addModule('/mic-worklet.js')
    source = c.createMediaStreamSource(stream)
    node = new AudioWorkletNode(c, 'mic', { numberOfInputs: 1, numberOfOutputs: 1 })
    detector = new Detector(c.sampleRate)
    detector.onStrike = strike => { if (!wasNoisy(strike.time)) emit({ type: 'strike', time: strike.time, strike }) }
    const d = detector
    node.port.onmessage = e => d.push(e.data.b, e.data.t)
    source.connect(node)
    // Safari only runs nodes that reach the output; this one is silent.
    const mute = c.createGain()
    mute.gain.value = 0
    node.connect(mute).connect(c.destination)
    stream.getAudioTracks()[0].addEventListener('ended', () => { stopMic(); setMic('lost') })
    setMic('on')
    return true
  } catch (e) {
    console.error('mic setup failed', e)
    stopMic()
    setMic('missing')
    return false
  }
}

export function stopMic() {
  source?.disconnect()
  node?.disconnect()
  if (node) node.port.onmessage = null
  stream?.getTracks().forEach(t => t.stop())
  source = null; node = null; stream = null; detector = null
  setSessionType('playback')
  setMic('off')
}

/** Works in Chrome/Edge/Android and MIDI-enabled iOS browsers; Safari simply lacks it. */
export async function startMidi() {
  if (typeof navigator.requestMIDIAccess !== 'function') return
  try {
    const access = await navigator.requestMIDIAccess()
    const hook = () => {
      midiOn = false
      access.inputs.forEach(i => {
        if (i.state !== 'connected') return
        midiOn = true
        i.onmidimessage = e => {
          const [st, n, v] = e.data ?? []
          if ((st & 0xf0) === 0x90 && v > 0) emit({ type: 'key', time: audio().currentTime, midi: n, source: 'midi' })
        }
      })
      stateSubs.forEach(f => f())
    }
    access.onstatechange = hook
    hook()
  } catch { /* not allowed: the mic still works */ }
}

// iOS pauses audio when the app goes to the background; pick up where we left off.
if (typeof document !== 'undefined') {
  const revive = async () => {
    if (document.visibilityState !== 'visible' || mic === 'off') return
    await wake()
    const track = stream?.getAudioTracks()[0]
    if (mic === 'on' && (!track || track.readyState === 'ended')) { stopMic(); setMic('lost') }
  }
  document.addEventListener('visibilitychange', revive)
  document.addEventListener('pointerdown', () => { if (mic === 'on') void wake() }, { passive: true })
}
