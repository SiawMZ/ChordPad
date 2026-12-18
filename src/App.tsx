import { useEffect, useRef, useState } from 'react'
import { latencyInfo, playChord, releaseAll, unlock, type SoundName } from './audio/engine'

// Step 1: latency test. Does a tap feel instant on the phone?
// Pass mark: reported audio delay ≤ 60 ms AND it feels instant.
// Stop mark: over 100 ms, or it feels clearly late → look at a native Android app.

const CHORDS = [
  { name: 'G', num: '1', bass: 43, notes: [55, 59, 62] },
  { name: 'D', num: '5', bass: 38, notes: [54, 57, 62] },
  { name: 'Em', num: '6', bass: 40, notes: [55, 59, 64] },
  { name: 'C', num: '4', bass: 36, notes: [55, 60, 64] },
]

type Feel = 'Instant' | 'Slight delay' | 'Clearly late'
type Output = 'Phone speaker' | 'Wired headphones' | 'Bluetooth'
type Result = { at: string; output: Output; sound: SoundName; audioMs: number | null; eventMs: number; feel: Feel }

const HISTORY_KEY = 'chordpad.latency.history'

function verdict(audioMs: number | null, feel: Feel) {
  if (feel === 'Clearly late' || (audioMs !== null && audioMs > 100)) return 'Stop'
  if (feel === 'Instant' && (audioMs === null || audioMs <= 60)) return 'Pass'
  return 'Borderline'
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [sound, setSound] = useState<SoundName>('piano')
  const [output, setOutput] = useState<Output>('Phone speaker')
  const [info, setInfo] = useState<ReturnType<typeof latencyInfo> | null>(null)
  const [eventMs, setEventMs] = useState<number[]>([])
  const [current, setCurrent] = useState<string | null>(null)
  const [history, setHistory] = useState<Result[]>(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') } catch { return [] }
  })
  const lastTap = useRef(0)

  useEffect(() => { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)) }, [history])

  async function start() {
    await unlock()
    setInfo(latencyInfo())
    setReady(true)
  }

  function tap(e: React.PointerEvent, i: number) {
    e.preventDefault()
    const c = CHORDS[i]
    playChord(c.bass, c.notes, sound)
    // Time from the touch reaching the browser to our handler running.
    const handling = Math.max(0, performance.now() - e.timeStamp)
    lastTap.current = performance.now()
    navigator.vibrate?.(10)
    setCurrent(c.name)
    setEventMs((prev) => [...prev.slice(-19), handling])
    setInfo(latencyInfo())
  }

  const avgEvent = eventMs.length ? eventMs.reduce((a, b) => a + b, 0) / eventMs.length : 0
  const audioMs = info ? (info.outputMs !== undefined ? info.baseMs + info.outputMs : null) : null

  function rate(feel: Feel) {
    setHistory((h) => [
      { at: new Date().toLocaleString(), output, sound, audioMs: audioMs === null ? null : Math.round(audioMs), eventMs: Math.round(avgEvent), feel },
      ...h,
    ].slice(0, 20))
  }

  if (!ready) {
    return (
      <main className="page center">
        <p className="eyebrow">Chord Pad · step 1</p>
        <h1>Latency test</h1>
        <p className="muted">Checks whether a tap plays sound instantly on this phone. Turn off silent mode and raise the volume first.</p>
        <button className="primary" onClick={start}>Start audio</button>
      </main>
    )
  }

  return (
    <main className="page">
      <header className="bar">
        <div className="seg" role="group" aria-label="Sound">
          {(['piano', 'pad'] as const).map((s) => (
            <button key={s} className={sound === s ? 'on' : ''} onClick={() => setSound(s)}>{s === 'piano' ? 'Piano' : 'Pad'}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Output">
          {(['Phone speaker', 'Wired headphones', 'Bluetooth'] as const).map((o) => (
            <button key={o} className={output === o ? 'on' : ''} onClick={() => setOutput(o)}>{o}</button>
          ))}
        </div>
        <button onClick={() => { releaseAll(); setCurrent(null) }}>Stop sound</button>
      </header>

      <section className="pads">
        {CHORDS.map((c, i) => (
          <button key={c.name} className={`pad ${current === c.name ? 'active' : ''}`} onPointerDown={(e) => tap(e, i)}>
            <span className="chord">{c.name}</span>
            <span className="num">{c.num}</span>
          </button>
        ))}
      </section>

      <section className="stats">
        <Stat label="Audio delay (browser reported)" value={audioMs === null ? 'Not reported' : `${Math.round(audioMs)} ms`} />
        <Stat label="Touch handling (avg of last 20)" value={eventMs.length ? `${Math.round(avgEvent)} ms` : '–'} />
        <Stat label="Sample rate" value={info ? `${info.sampleRate} Hz` : '–'} />
      </section>

      <section className="rate">
        <p className="muted">Tap the pads in rhythm for 20 seconds, then rate how it felt.</p>
        <div className="rate-buttons">
          {(['Instant', 'Slight delay', 'Clearly late'] as const).map((f) => (
            <button key={f} onClick={() => rate(f)}>{f}</button>
          ))}
        </div>
        <p className="muted small">Pass: ≤ 60 ms and feels instant. Stop: over 100 ms or clearly late.</p>
      </section>

      {history.length > 0 && (
        <section>
          <table className="history">
            <thead><tr><th>Output</th><th>Sound</th><th>Audio</th><th>Touch</th><th>Feel</th><th>Result</th></tr></thead>
            <tbody>
              {history.map((r, i) => (
                <tr key={i}>
                  <td>{r.output}</td><td>{r.sound}</td>
                  <td>{r.audioMs === null ? '–' : `${r.audioMs} ms`}</td>
                  <td>{r.eventMs} ms</td><td>{r.feel}</td>
                  <td className={verdict(r.audioMs, r.feel).toLowerCase()}>{verdict(r.audioMs, r.feel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="small-btn" onClick={() => setHistory([])}>Clear results</button>
        </section>
      )}
    </main>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <span className="value">{value}</span>
    </div>
  )
}
