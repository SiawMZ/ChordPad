"""Render the notes from song-to-notes.ts into audio, using the app's sounds:
the Salamander piano samples in public/piano and the same detuned-saw pad.
Usage: python tools/render.py notes.json out.wav"""
import json, subprocess, sys
import numpy as np

SR = 44100
NAMES = ['C', 'Ds', 'Fs', 'A']


def load_samples():
    samples = {}
    for o in range(1, 7):
        for i, n in enumerate(NAMES):
            samples[12 * (o + 1) + i * 3] = f'public/piano/{n}{o}.mp3'
    samples[96] = 'public/piano/C7.mp3'
    out = {}
    for midi, path in samples.items():
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                             capture_output=True, check=True).stdout
        out[midi] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)
    return out


def envelope(n, attack_s, hold_s, fade_s):
    """Linear attack, then hold, then linear fade to silence."""
    env = np.ones(n, dtype=np.float32)
    a = int(attack_s * SR)
    if a > 0:
        env[:min(a, n)] = np.linspace(0, 1, a, dtype=np.float32)[:min(a, n)]
    h = int(hold_s * SR)
    f = int(fade_s * SR)
    if h < n:
        end = min(n, h + f)
        env[h:end] *= np.linspace(1, 0, f, dtype=np.float32)[:end - h]
        env[end:] = 0
    return env


def piano_note(samples, midi, length_s):
    sm = min(samples, key=lambda m: abs(m - midi))
    buf = samples[sm]
    rate = 2 ** ((midi - sm) / 12)
    n = int(length_s * SR)
    pos = np.arange(n) * rate
    pos = pos[pos < len(buf) - 1]
    out = np.stack([np.interp(pos, np.arange(len(buf)), buf[:, c]) for c in (0, 1)], axis=1)
    return out.astype(np.float32)


def pad_note(midi, length_s):
    n = int(length_s * SR)
    t = np.arange(n) / SR
    f = 440 * 2 ** ((midi - 69) / 12)
    wave = np.zeros(n, dtype=np.float64)
    for cents in (-7, 0, 7):
        ff = f * 2 ** (cents / 1200)
        wave += 0.3 * (2 * ((t * ff) % 1) - 1)  # sawtooth
    # One-pole low-pass near 1200 Hz, like the app's filter.
    alpha = 1 - np.exp(-2 * np.pi * 1200 / SR)
    y = np.empty(n)
    acc = 0.0
    for i in range(n):  # simple loop; pad notes are few
        acc += alpha * (wave[i] - acc)
        y[i] = acc
    return np.stack([y, y], axis=1).astype(np.float32)


def main():
    data = json.load(open(sys.argv[1], encoding='utf-8'))
    samples = load_samples()
    mix = np.zeros((int(data['length'] * SR), 2), dtype=np.float32)
    for nt in data['notes']:
        start = int(nt['t'] * SR)
        hold = max(0.01, nt['end'] - nt['t'])
        length = hold + nt['fade'] + 0.05
        if nt['kind'] == 'piano':
            sound = piano_note(samples, nt['midi'], length) * nt['vel']
            env = envelope(len(sound), 0.0, hold, nt['fade'])
        else:
            sound = pad_note(nt['midi'], length) * nt['vel'] * 0.5
            env = envelope(len(sound), nt.get('attack', 0.35), hold, nt['fade'])
        sound = sound * env[:, None]
        end = min(len(mix), start + len(sound))
        mix[start:end] += sound[:end - start]
    mix *= 0.8  # app master volume
    # Gentle limiter in place of the app's compressor, then normalise to -1 dB.
    mix = np.tanh(mix * 1.2) / 1.2
    mix *= 0.89 / max(1e-6, np.abs(mix).max())
    pcm = (mix * 32767).astype('<i2')
    import wave
    with wave.open(sys.argv[2], 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    main()
