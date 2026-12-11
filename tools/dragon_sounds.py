# Build the baby-dragon clips from REAL CC0 creature recordings: python tools/dragon_sounds.py   (deterministic; needs ffmpeg with rubberband)
# Sources (Freesound, all CC0, see sounds-raw/dragon/CREDITS-draft.txt) sit in sounds-raw/dragon/ as the site's 128 kbps previews.
# Each call is cut, pitched UP 2-5 semitones with rubberband (formants preserved), cleaned with tools/sounds_clean.clean and
# level-matched like the panda clips (RMS 0.15, peak <= -3 dBFS). No synthesis.
import os, sys
import numpy as np
from scipy.io import wavfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sounds_clean import clean
from panda_sounds import shifted, match_rms, f0_median, SR

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'sounds-raw', 'dragon')
OUT = os.path.join(ROOT, 'assets', 'sounds', 'dragon')

BABY, DILO, CRE, SQ = '772686_baby_beast.mp3', '790264_dilophosaurus.mp3', '867584_creature_calls.mp3', '387070_squeels.mp3'
BABY2 = '824911_baby_creature.mp3'
# name -> (file, start s, end s, semitones up, what it is)
CUTS = {
    'a': ('772686', 3.70, 4.42, 4, 'tonal baby chirp'),
    'b': ('824911', 28.55, 29.45, 2, 'double chirp'),
    'c': ('867584', 9.92, 10.82, 2, 'rising squeak'),
    'd': ('772686', 9.31, 10.08, 3, 'long soft chirp'),
    'e': ('867584', 3.98, 4.60, 5, 'tiny rawr / growl'),
    'f': ('824911', 30.55, 30.96, 3, 'short soft chirp'),
    'g': ('790264', 25.78, 26.22, 3, 'short soft chirp'),
    'hungry': ('387070', 33.65, 34.75, 2, 'whine'),
}
FILES = {'772686': BABY, '790264': DILO, '867584': CRE, '387070': SQ, '824911': BABY2}

def main():
    os.makedirs(OUT, exist_ok=True)
    for k, (fid, a, b, st, kind) in CUTS.items():
        fn = FILES[fid]
        y = match_rms(clean(shifted(os.path.join(RAW, fn), a, b, st), SR))
        name = 'dragon_%s.wav' % k
        wavfile.write(os.path.join(OUT, name), SR, np.round(y * 32767).astype(np.int16))
        print('%-18s %-24s %-18s +%d st %.2fs peak %.3f rms %.3f f0~%4.0f Hz' % (name, fn, kind, st, len(y) / SR, np.abs(y).max(), np.sqrt(np.mean(y ** 2)), f0_median(y)))

if __name__ == '__main__':
    main()
