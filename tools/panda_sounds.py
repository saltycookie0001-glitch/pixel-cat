# Build the panda clips from REAL giant panda recordings: python tools/panda_sounds.py   (deterministic; needs ffmpeg with rubberband)
# Sources (CC BY 4.0, see CREDITS.txt) sit in sounds-raw/panda/. Each call is cut, pitched UP 2-4 semitones with
# rubberband (formants preserved, duration kept), then cleaned with tools/sounds_clean.clean (150 Hz high-pass, expander,
# trim, fades) and level-matched to the cat clips (RMS 0.15, peak <= -3 dBFS). No synthesis.
import os, subprocess, sys
import numpy as np
from scipy.io import wavfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sounds_clean import clean

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'sounds-raw', 'panda')
OUT = os.path.join(ROOT, 'assets', 'sounds', 'panda')
RMS_TARGET, PEAK = 0.15, 10 ** (-3 / 20)

F, P = 'figshare_Audio_S%d.wav', 'plos_S%d_%s.wav'
# name -> (file, start s, end s, semitones up, call type)
CUTS = {
    'a': (F % 3, 0.0, 0.67, 3, 'female chirp'),
    'b': (F % 5, 0.0, 0.57, 3, 'male bleat'),
    'c': (F % 6, 0.03, 0.53, 4, 'female tonal moan'),
    'd': (P % (1, 'male_bleat'), 0.0, 0.54, 2, 'male bleat'),
    'e': (P % (2, 'male_chirp'), 0.0, 0.43, 3, 'male chirp'),
    'f': (F % 4, 0.23, 0.60, 4, 'female chirp (end part)'),
    'g': (P % (6, 'male_honk'), 0.03, 0.47, 3, 'male honk (start)'),
    'hungry': (P % (3, 'male_moan'), 0.43, 1.40, 3, 'male moan'),
}

def shifted(path, a, b, semis):  # cut, resample to 44.1 kHz, formant-preserving pitch shift, 16-bit mono pipe
    af = 'aresample=%d,rubberband=pitch=%.6f:formant=preserved' % (SR, 2 ** (semis / 12))
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), '-t', str(b - a), '-i', path, '-ac', '1', '-af', af,
                        '-f', 's16le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float64) / 32768

def match_rms(y):  # ponytail: soft knee above half peak, not a real compressor; upgrade path is a proper limiter
    for _ in range(6):
        y = y * RMS_TARGET / np.sqrt(np.mean(y ** 2)); a = np.abs(y); k = 0.5 * PEAK
        y = np.where(a > k, np.sign(y) * (k + (PEAK - k) * np.tanh((a - k) / (PEAK - k))), y)
    return y

def f0_median(x):  # autocorrelation pitch over loud 40 ms frames, 150-2500 Hz
    h, out = int(0.04 * SR), []
    lvl = np.sqrt(np.mean(x[:len(x) // h * h].reshape(-1, h) ** 2, axis=1))
    for i, l in enumerate(lvl):
        if l < 0.5 * lvl.max(): continue
        s = x[i * h:(i + 1) * h]; ac = np.correlate(s, s, 'full')[h - 1:]
        lo, hi = SR // 2500, SR // 150
        out.append(SR / (lo + np.argmax(ac[lo:hi])))
    return np.median(out) if out else 0

def main():
    os.makedirs(OUT, exist_ok=True)
    for k, (fn, a, b, st, kind) in CUTS.items():
        y = match_rms(clean(shifted(os.path.join(RAW, fn), a, b, st), SR))
        name = 'panda_%s.wav' % k
        wavfile.write(os.path.join(OUT, name), SR, np.round(y * 32767).astype(np.int16))
        print('%-16s %-28s %-24s +%d st %.2fs peak %.3f rms %.3f f0~%4.0f Hz' % (name, fn, kind, st, len(y) / SR, np.abs(y).max(), np.sqrt(np.mean(y ** 2)), f0_median(y)))

if __name__ == '__main__':
    main()
