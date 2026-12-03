"""打印 BGM 的响度曲线（每秒一格）和最强的重拍，用来定每一拍台词的时间。
  python tools/beats.py public/audio/bgm.mp3
借用 ../../danren/mapwar/audio.py（纯 numpy + ffmpeg）。"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'danren'))
import numpy as np
from mapwar.audio import load, loud_sections, onsets

y = load(sys.argv[1] if len(sys.argv) > 1 else 'public/audio/bgm.mp3')
print(f'时长 {len(y) / 48000:.2f} 秒')
sec = loud_sections(y, 1.0)
arr = np.asarray(sec, dtype=float)
db = arr[:, -1] if arr.ndim == 2 else arr
lo, hi = float(np.min(db)), float(np.max(db))
print('每秒响度（#越多越响）：')
for i, v in enumerate(db):
    print(f'{i:4d}s {"#" * int(1 + 40 * (v - lo) / (hi - lo + 1e-9))}')
print('最强的 40 个重拍（秒）：')
print(' '.join(f'{t:.2f}' for t in sorted(onsets(y, 40))))
