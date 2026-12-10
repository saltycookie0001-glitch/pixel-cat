# Clean the cat clips: python tools/sounds_clean.py <src_dir> <dst_dir>   (keep the originals OUTSIDE assets/)
# Per clip: 150 Hz high-pass (hum/rumble), soft downward expander (hiss between and after sounds),
# trim head/tail to -20 dB under the peak (drops reverb tails and room noise), fades, normalize to -3 dBFS.
import sys, glob, os
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

HP_HZ, PEAK_DB, TRIM_REL_DB, PAD_S = 150, -3.0, -20.0, 0.02
FADE_IN_S, FADE_OUT_S = 0.012, 0.06
EXP_RANGE_DB, EXP_RATIO = 18.0, 2.0

def db(a): return 20 * np.log10(np.maximum(a, 1e-9))

def envelope(x, sr, win_s=0.02):
    n = max(1, int(sr * win_s))
    return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))

def clean(x, sr):
    x = sosfiltfilt(butter(4, HP_HZ, 'highpass', fs=sr, output='sos'), x)
    env = db(envelope(x, sr))
    top = np.percentile(env, 99)
    floor = np.percentile(env, 5)
    thr = min(floor + 8.0, top - 25.0)                       # expander threshold: just above the noise floor
    gain_db = np.clip((env - thr) * (EXP_RATIO - 1), -EXP_RANGE_DB, 0)
    k = int(sr * 0.02); gain_db = np.convolve(gain_db, np.ones(k) / k, 'same')   # smooth: no zipper noise
    x = x * 10 ** (gain_db / 20)
    env = db(envelope(x, sr, 0.03))
    keep = np.where(env > env.max() + TRIM_REL_DB)[0]
    a, b = max(0, keep[0] - int(PAD_S * sr)), min(len(x), keep[-1] + int(PAD_S * sr))
    x = x[a:b].copy()
    fi, fo = int(FADE_IN_S * sr), int(FADE_OUT_S * sr)
    x[:fi] *= np.linspace(0, 1, fi) ** 2
    x[-fo:] *= np.linspace(1, 0, fo) ** 2
    return x * 10 ** (PEAK_DB / 20) / np.abs(x).max()

if __name__ == '__main__':
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    for p in sorted(glob.glob(os.path.join(src, '*.wav'))):
        sr, x = wavfile.read(p)
        y = clean(x.astype(np.float64) / 32768, sr)
        wavfile.write(os.path.join(dst, os.path.basename(p)), sr, np.round(y * 32767).astype(np.int16))
        print(os.path.basename(p), f'{len(x) / sr:.2f}s -> {len(y) / sr:.2f}s')
