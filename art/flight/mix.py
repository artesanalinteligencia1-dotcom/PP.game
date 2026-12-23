"""Joins the shots of reel.cjs with the game's flight music and the approved sounds.

Run: python art/flight/mix.py <folder with r_0.mp4 ... r_6.mp4> <approved sounds folder> <out.mp4>
"""
import subprocess, sys
from pathlib import Path

shots, sounds, out = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
END = 35.5
CUTS = (4, 8.5, 13, 18, 24, 29)
HITS = ([('proyector', 0, .5)] + [('golpe_suave', t, .55) for t in CUTS]
        + [('latido', 19 + 1.3 * i, g) for i, g in enumerate((.5, .6, .75, .9))]  # the shadow comes closer
        + [('madera', 29 + t, 1) for t in (2.2, 2.8, 3.4)] + [('caida', 34.3, .6)])  # someone knocks

lista = shots / 'lista.txt'
lista.write_text(''.join(f"file 'r_{i}.mp4'\n" for i in range(7)))
music = Path(__file__).parents[2] / 'src/assets/audio/music/flight-ambient.mp3'
args = ['-f', 'concat', '-i', str(lista), '-i', str(music)]
f = [f'[1:a]atrim=0:{END},afade=in:d=1.2,afade=out:st={END - 1.9}:d=1.9,volume=0.75,aresample=48000[m]']
names = '[m]'
for i, (name, at, gain) in enumerate(HITS):
    args += ['-i', str(sounds / f'{name}.wav')]
    ms = int(at * 1000)
    f.append(f'[{i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,volume={gain},adelay={ms}|{ms}[s{i}]')
    names += f'[s{i}]'
f.append(f'{names}amix=inputs={len(HITS) + 1}:normalize=0:duration=first,loudnorm=I=-17:TP=-1.2:LRA=11[a]')
f.append(f'[0:v]fade=in:d=0.5,fade=out:st={END - 0.7}:d=0.7[v]')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args, '-filter_complex', ';'.join(f), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264',
                '-crf', '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-t', str(END), out], check=True)
