# Report per-file stats for WAV clips: python tools/sounds_analyze.py <dir>
import sys, glob, os
import numpy as np
from scipy.io import wavfile
from scipy.signal import find_peaks

def db(x): return 20 * np.log10(max(x, 1e-9))

def analyze(path):
    sr, x = wavfile.read(path)
    ch = 1 if x.ndim == 1 else x.shape[1]
    x = (x if x.ndim == 1 else x.mean(1)).astype(np.float64) / 32768
    n = int(sr * 0.01)
    fr = np.sqrt((x[: len(x) // n * n].reshape(-1, n) ** 2).mean(1))
    floor = db(np.percentile(fr, 5))                 # quietest 5% of 10 ms frames = noise floor
    edge = int(sr * 0.03)
    lead, trail = db(np.sqrt((x[:edge] ** 2).mean())), db(np.sqrt((x[-edge:] ** 2).mean()))
    env = np.convolve(fr, np.ones(5) / 5, 'same')
    pk, _ = find_peaks(env, height=env.max() * 0.35, distance=15, prominence=env.max() * 0.15)  # >=150 ms apart, clear dip
    spec = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / sr)
    lo = spec[f < 120].sum() / spec.sum(); hi = spec[f > 8000].sum() / spec.sum()
    return dict(f=os.path.basename(path), sr=sr, ch=ch, dur=len(x) / sr, peak=db(np.abs(x).max()), rms=db(np.sqrt((x ** 2).mean())),
                floor=floor, lead=lead, trail=trail, bursts=len(pk), lo120=lo * 100, hi8k=hi * 100)

if __name__ == '__main__':
    print('file        sr    ch  dur    peak   rms    floor  lead   trail  bursts  <120Hz%  >8k%')
    for p in sorted(glob.glob(os.path.join(sys.argv[1], '*.wav'))):
        r = analyze(p)
        print(f"{r['f']:<11} {r['sr']} {r['ch']}  {r['dur']:.2f}  {r['peak']:6.1f} {r['rms']:6.1f} {r['floor']:6.1f} {r['lead']:6.1f} {r['trail']:6.1f} {r['bursts']:5d}   {r['lo120']:6.2f}  {r['hi8k']:6.2f}")
