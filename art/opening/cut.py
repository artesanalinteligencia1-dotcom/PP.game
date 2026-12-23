"""Cuts the opening film: 46.8 s, 1280x720, 24 fps, one file per language with the same picture.

Run: python art/opening/cut.py <clips> <voice> <music.wav> <work folder> <rife.exe> [picture|sound]
<clips> comes from animate.py and film.cjs, <voice> from voice.py, <music.wav> from music.py.
Output: public/videos/opening.<lang>.mp4. The subtitles are separate (voice.py) so the picture stays clean.
"""
import shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CLIPS, VOICE, MUSIC, WORK, RIFE = (Path(p) for p in sys.argv[1:6])
ONLY = sys.argv[6] if len(sys.argv) > 6 else ''
SFX = ROOT / 'src' / 'assets' / 'audio' / 'sfx'
FPS, END = 24, 46.8

# shot, first and last drawn frame, from, to (s), crop (x, y, width; share of the frame)
SHOTS = [
    ('workshop', 0, 50, 1.0, 7.1, (0, 0, 1)),
    ('workshop', 50, 80, 7.1, 10.7, (0.17, 0.2, 0.62)),
    ('notebook', 0, 70, 10.7, 14.9, (0, 0, 1)),
    ('open-salsa', 0, 0, 14.9, 17.3, (0, 0, 1)),
    ('open-roof', 0, 0, 17.3, 21.7, (0, 0, 1)),
    ('build', 0, 42, 21.7, 25.3, (0, 0, 1)),
    ('pad', 14, 76, 25.3, 27.6, (0, 0, 1)),
    ('thread', 0, 210, 27.6, 36.4, (0, 0, 1)),
    ('blast', 10, 52, 36.4, 38.2, (0, 0, 1)),
    ('lander', 0, 80, 38.2, 43.0, (0.03, 0.03, 0.94)),
]
# sound, at (s), volume, filter
HITS = [
    ('projector', 0.1, 0.5, ''), ('shutter', 7.08, 0.5, ''), ('thud', 10.68, 0.55, ''), ('stamp', 17.28, 0.3, ''),
    ('liftoff', 25.3, 0.5, 'lowpass=f=420,afade=t=out:st=2:d=0.6,atrim=0:2.7'), ('switch', 27.9, 0.6, ''), ('switch', 28.6, 0.6, ''),
    ('heartbeat', 31.5, 0.7, ''), ('heartbeat', 32.5, 0.85, ''), ('drop', 33.6, 0.9, ''), ('switch', 34.75, 0.7, ''),
    ('explosion', 36.4, 0.55, 'lowpass=f=900,afade=t=out:st=1.4:d=0.7,atrim=0:2.2'),
    ('knock', 43.5, 0.95, ''), ('knock', 44.5, 0.95, ''), ('knock', 45.5, 1, ''),
]


def run(*a):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[-1500:])


def frames(t):
    return round(t * FPS)


def picture():
    parts = []
    for k, (shot, a, b, t0, t1, (x, y, w)) in enumerate(SHOTS):
        n = frames(t1) - frames(t0)
        part = WORK / f'part{k}.mkv'
        look = f'crop=iw*{w}:ih*{w}:iw*{x}:ih*{y},scale=1280:720:flags=lanczos,setsar=1,format=yuv420p'
        if k == 0:
            look += ',fade=t=in:st=0:d=1.1'
        if shot == 'thread':
            look += ',eq=gamma=1.28:saturation=1.06'
        if shot == 'lander':
            look += f',fade=t=out:st={t1 - t0 - 1.6:.2f}:d=1.5'
        if shot.startswith('open-'):
            source = ['-i', CLIPS / f'{shot}.mp4']
        elif shot == 'thread':
            source = ['-framerate', FPS, '-i', CLIPS / shot / 'f%03d.jpg']
        else:
            src, out = WORK / f'in{k}', WORK / f'rife{k}'
            for d in (src, out):
                shutil.rmtree(d, ignore_errors=True)
                d.mkdir(parents=True)
            for j, f in enumerate(range(a, b + 1)):
                shutil.copy(CLIPS / shot / f'f{f:03d}.png', src / f'{j:08d}.png')
            subprocess.run([str(RIFE), '-i', str(src), '-o', str(out), '-n', str(n), '-m', 'rife-v4.6'], cwd=RIFE.parent, capture_output=True, check=True)
            source = ['-framerate', FPS, '-i', out / '%08d.png']
        run('ffmpeg', '-y', *source, '-vf', look, '-frames:v', n, '-r', FPS, '-an', '-c:v', 'libx264', '-crf', 10, '-preset', 'veryfast', part)
        parts.append(part)
        print(shot, n, flush=True)
    black = frames(SHOTS[0][3]), frames(END) - frames(SHOTS[-1][4])
    inputs = [i for p in parts for i in ('-i', p)]
    graph = ''.join(f'[{i}:v]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=1[c];[c]tpad=start={black[0]}:stop={black[1]}:color=black,vignette=PI/8,eq=saturation=0.94:contrast=1.03,format=yuv420p[v]'
    run('ffmpeg', '-y', *inputs, '-filter_complex', graph, '-map', '[v]', '-r', FPS, '-c:v', 'libx264', '-crf', 24, '-preset', 'slow', '-movflags', '+faststart', WORK / 'picture.mp4')


def sound(lang):
    inputs = ['-i', WORK / 'picture.mp4', '-i', VOICE / f'{lang}.wav', '-i', MUSIC]
    # the music carries the story and dies with the thread; after it there is only what knocks
    graph = ['[1:a]aformat=channel_layouts=stereo,volume=1.0[voice]',
             f'[2:a]aformat=sample_rates=48000:channel_layouts=stereo,loudnorm=I=-31:TP=-8,aresample=48000,atrim=0:33.75,afade=t=in:d=2,afade=t=out:st=33.58:d=0.17[music]']
    names = '[voice][music]'
    for i, (name, at, vol, fx) in enumerate(HITS):
        inputs += ['-i', SFX / f'{name}.mp3']
        graph.append(f'[{i + 3}:a]aformat=sample_rates=48000:channel_layouts=stereo,{fx + "," if fx else ""}volume={vol},adelay={round(at * 1000)}:all=1[h{i}]')
        names += f'[h{i}]'
    graph.append(f'{names}amix=inputs={len(HITS) + 2}:normalize=0:duration=longest,atrim=0:{END},apad=whole_dur={END},volume=1.45,alimiter=limit=0.89:level=0[a]')
    run('ffmpeg', '-y', *inputs, '-filter_complex', ';'.join(graph), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', ROOT / 'public' / 'videos' / f'opening.{lang}.mp4')


WORK.mkdir(parents=True, exist_ok=True)
if ONLY != 'sound':
    picture()
if ONLY != 'picture':
    for lang in ('es', 'en'):
        sound(lang)
