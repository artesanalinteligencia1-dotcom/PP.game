# Sound effects (ElevenLabs, generated 2026-11-02 for this project)

The game loads any of these files automatically if present (`src/audio/audio.ts`):

countdown.mp3 · liftoff.mp3 · staging.mp3 · fairing.mp3 · deploy.mp3 · orbit.mp3 · explosion.mp3 · alert.mp3 · success.mp3 · failure.mp3

Normalise with: `ffmpeg -i in.mp3 -af loudnorm=I=-18:TP=-1.5 -b:a 96k out.mp3`.

knock.mp3 = one knock on wood, from the owner's approved set (`madera.wav`, 2026-12-22).

projector · typewriter · thud · heartbeat · stamp · drop · shutter · switch (.mp3): also from the owner's approved set (2026-12-22). Cuts and transitions only ever use sounds from that set: no whooshes, risers or scanner sweeps.
