"""Cuts the narration (Riko, Google AI Studio, one take per language) into phrases and lays each one at its place in the
film, so the Spanish and the English version share the same picture. Writes <out>/<lang>.wav and the captions.

Run: python art/opening/voice.py <folder with es.raw.wav and en.raw.wav> <out folder>
"""
import subprocess, sys
from pathlib import Path
import numpy as np

SR, LENGTH = 48000, 46.8
CAPTIONS = Path(__file__).resolve().parents[2] / 'public' / 'videos'
# (start in the film, caption). A caption that starts with + is added to the one before.
FILM = {
    'es': [
        (1.0, 'París, década de 1890.'), (2.0, '+'), (5.1, 'El peruano Pedro Paulet'), (7.2, '+ afirma haber encendido un motor cohete.'),
        (11.0, 'Nadie lo pudo comprobar.'), (13.1, 'Quedó un cuaderno.'), (15.3, 'Más de un siglo después,'), (17.4, '+ cuatro amigos lo abren…'),
        (19.6, '…y prometen terminarlo.'), (22.2, 'Tu trabajo:'), (23.4, '+ construir las naves.'), (25.6, 'Y subir a ellas.'),
        (28.0, 'De dos en dos,'), (29.5, '+ atados al mismo hilo.'), (32.4, 'Si el hilo se corta,'), (34.6, '+ alguien no vuelve.'),
        (38.6, 'Y allá arriba…'), (40.4, '+ alguien ya está golpeando.'),
    ],
    'en': [
        (1.0, 'Paris, the 1890s.'), (2.0, '+'), (4.9, 'Pedro Paulet, a Peruvian,'), (7.4, '+ claims to have fired a rocket engine.'),
        (11.0, 'No one could prove it.'), (13.0, 'A notebook was left behind.'), (15.3, 'More than a century later,'), (17.3, '+ four friends open it…'),
        (19.5, '…and promise to finish it.'), (22.2, 'Your job:'), (23.4, '+ build the ships.'), (25.6, 'And board them.'),
        (28.0, 'Two by two,'), (29.5, '+ tied to the same thread.'), (32.4, 'If the thread is cut,'), (34.4, '+ someone does not come back.'),
        (38.6, 'And up there…'), (40.4, '+ someone is already knocking.'),
    ],
}


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', 'highpass=f=60', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def pieces(a, gap=0.4):
    """The spoken stretches of a take: loud enough, and split wherever the narrator stops for `gap` seconds."""
    hop = SR // 100
    rms = np.sqrt((a[: len(a) // hop * hop].reshape(-1, hop) ** 2).mean(1))
    loud = np.flatnonzero(rms > np.percentile(rms, 95) * 10 ** (-28 / 20))
    cuts = np.flatnonzero(np.diff(loud) > gap * 100)
    begins, ends = np.r_[loud[0], loud[cuts + 1]], np.r_[loud[cuts], loud[-1]]
    return [(max(0, b * hop - int(0.05 * SR)), min(len(a), e * hop + int(0.16 * SR))) for b, e in zip(begins, ends)]


def stamp(s):
    return f'{int(s // 3600):02d}:{int(s // 60) % 60:02d}:{s % 60:06.3f}'


if __name__ == '__main__':
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for lang, film in FILM.items():
        take = load(source / f'{lang}.raw.wav')
        found = pieces(take)
        print(lang, len(found), 'pieces for', len(film), [(round(b / SR, 2), round(e / SR, 2)) for b, e in found])
        if len(found) != len(film):
            sys.exit('the take does not split into the expected phrases')
        track, cues = np.zeros(int(LENGTH * SR), np.float32), []
        for (at, text), (b, e) in zip(film, found):
            bit = take[b:e].copy()
            fade = np.minimum(1, np.minimum(np.arange(len(bit)), np.arange(len(bit))[::-1]) / (0.03 * SR))
            i = int(at * SR)
            track[i : i + len(bit)] += bit * fade
            end = at + len(bit) / SR
            if cues and text.startswith('+'):
                cues[-1][1:] = [end, cues[-1][2] + text[1:]]
            else:
                cues.append([at, end, text])
        for a, b in zip(cues, cues[1:]):
            if b[0] < a[1] + 0.05:
                sys.exit(f'{lang}: "{a[2]}" runs into the next line')
        track *= 0.1 / np.sqrt((track[np.abs(track) > 0.01] ** 2).mean())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', str(out / f'{lang}.wav')], input=np.clip(track, -0.98, 0.98).tobytes(), check=True)
        vtt = 'WEBVTT\n\n' + '\n\n'.join(f'{stamp(a)} --> {stamp(min([b + 0.35] + [c[0] for c in cues[i + 1:i + 2]]))}\n{text}' for i, (a, b, text) in enumerate(cues)) + '\n'
        (CAPTIONS / f'opening.{lang}.vtt').write_text(vtt, encoding='utf8', newline='\n')
        for a, b, text in cues:
            print(f'  {a:5.1f}–{b:5.1f} {text}')
