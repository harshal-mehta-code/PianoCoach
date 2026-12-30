/** Saves short recordings on the device (IndexedDB), so progress can be heard. */
import { micStream, startMic } from './input.ts'

export interface Take { id: number; title: string; at: number; secs: number; blob: Blob }

function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('pianocoach', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('takes', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => {
    const r = f(d.transaction('takes', mode).objectStore('takes'))
    r.onsuccess = () => { ok(r.result); d.close() }
    r.onerror = () => { no(r.error); d.close() }
  })
}
export const takes = () => tx<Take[]>('readonly', s => s.getAll() as IDBRequest<Take[]>).then(a => a.sort((x, y) => x.at - y.at))
export const deleteTake = (id: number) => tx('readwrite', s => s.delete(id))
export const saveTake = (t: Take) => tx('readwrite', s => s.put(t))

export async function record(): Promise<{ stop: () => Promise<{ blob: Blob; secs: number }> } | null> {
  if (typeof MediaRecorder === 'undefined' || !(await startMic())) return null
  const stream = micStream()
  if (!stream) return null
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 96000 })
  const parts: Blob[] = []
  const t0 = performance.now()
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
  rec.start(1000)
  return {
    stop: () => new Promise(ok => {
      rec.onstop = () => ok({ blob: new Blob(parts, { type: rec.mimeType }), secs: (performance.now() - t0) / 1000 })
      rec.stop()
    }),
  }
}
