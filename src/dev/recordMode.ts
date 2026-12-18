// Recording mode (open the app with ?record). Used to make demo videos:
// captures the app's own sound, shows a dot where each tap lands, and a caption.
import * as engine from '../audio/engine'
import * as theory from '../music/theory'
import { addOutput, getContext } from '../audio/engine'

declare global {
  interface Window {
    __rec?: { start: () => void; stop: () => Promise<string>; caption: (text: string) => void }
    __engine?: typeof engine
    __theory?: typeof theory
  }
}

export function setupRecordMode() {
  if (!new URLSearchParams(location.search).has('record')) return

  const style = document.createElement('style')
  style.textContent = `
    .tap-dot { position: fixed; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
      background: rgba(220, 60, 40, 0.45); border: 2px solid rgba(220, 60, 40, 0.9); pointer-events: none;
      z-index: 99; animation: tapfade 450ms ease-out forwards; }
    @keyframes tapfade { to { transform: scale(1.6); opacity: 0; } }
    .rec-caption { position: fixed; left: 50%; bottom: 6px; transform: translateX(-50%); z-index: 98;
      background: rgba(29, 29, 27, 0.85); color: #efede8; font: 500 13px system-ui; padding: 4px 10px;
      border-radius: 6px; pointer-events: none; white-space: nowrap; }`
  document.head.appendChild(style)

  window.addEventListener('pointerdown', (e) => {
    const dot = document.createElement('div')
    dot.className = 'tap-dot'
    dot.style.left = `${e.clientX}px`
    dot.style.top = `${e.clientY}px`
    document.body.appendChild(dot)
    setTimeout(() => dot.remove(), 500)
  }, true)

  const caption = document.createElement('div')
  caption.className = 'rec-caption'
  caption.style.display = 'none'
  document.body.appendChild(caption)

  // The page's own engine, so recording scripts can play exactly what the app plays.
  window.__engine = engine
  window.__theory = theory
  let recorder: MediaRecorder | null = null
  let chunks: Blob[] = []
  let dest: MediaStreamAudioDestinationNode | null = null
  window.__rec = {
    start() {
      chunks = []
      if (!dest) { dest = getContext().createMediaStreamDestination(); addOutput(dest) }
      recorder = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 })
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.start()
    },
    stop() {
      return new Promise((resolve) => {
        recorder!.onstop = async () => {
          const buf = new Uint8Array(await new Blob(chunks).arrayBuffer())
          let bin = ''
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
          resolve(btoa(bin))
        }
        recorder!.stop()
      })
    },
    caption(text: string) {
      caption.textContent = text
      caption.style.display = text ? 'block' : 'none'
    },
  }
}
