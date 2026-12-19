import { useEffect, useState } from 'react'
import { metronomeRunning, onBeat, startMetronome, stopMetronome } from '../audio/engine'

/** Beat lights at the top right. Tap to start or stop; the Tempo knob sets the speed. */
export function Metronome({ bpm, beats }: { bpm: number; beats: number }) {
  const [beat, setBeat] = useState(-1)
  const [on, setOn] = useState(metronomeRunning())
  useEffect(() => {
    onBeat((b) => setBeat(b))
    return () => onBeat(null)
  }, [])
  return (
    <div className="metronome">
      <button className={`metro-main ${on ? 'running' : ''}`} aria-label={on ? 'Stop metronome' : 'Start metronome'}
        onClick={() => { if (on) { stopMetronome(); setBeat(-1) } else startMetronome(); setOn(!on) }}>
        <span className="metro-leds" aria-hidden="true">
          {Array.from({ length: beats }, (_, i) => <i key={i} className={`${i === 0 ? 'one' : ''} ${on && beat === i ? 'lit' : ''}`} />)}
        </span>
        <span className="metro-bpm">{bpm}</span>
      </button>
    </div>
  )
}
