"""Paints the places the spacecraft sees, on this PC (ComfyUI + Z-Image Turbo, no cost).

ComfyUI has to be listening on 127.0.0.1:8188. Run: python art/flight/paint.py <comfy folder> <out folder> [name[:seed] ...]
`view_*` are looked at from straight above and photographed by the player; `limb_*` are behind the spacecraft; `next_*` are
the last page of the notebook. The chosen ones go to src/assets/flight as webp.
"""
import json, shutil, sys, time, urllib.request
from pathlib import Path

URL = 'http://127.0.0.1:8188'
W, H = 1920, 1088
INK = ('Graphic novel illustration, confident black ink outlines, cross-hatching in the shadows, flat painted colour, muted ochre, terracotta, '
       'bone white and deep indigo palette, cinematic light, no text, no letters, no frame, no border.')
TOP = 'Satellite picture seen from straight above, vertical top-down view, no horizon, no sky.'
SHOTS = {
    # ---- straight down: the pictures the player takes
    'view_amazon': f'{TOP} A wide brown river with many looping meanders and oxbow lakes crosses endless dark green rainforest, a black river joins it and the two waters run side by side without mixing, a few small white clouds with shadows.',
    'view_fire': f'{TOP} Drone picture looking down on the tops of the trees of an endless dark green rainforest, no trunks visible. A ragged ring of bright orange flames eats the forest around a round black burnt scar in the lower left, long streaks of grey brown smoke drift to the upper right and hide part of the forest.',
    'view_andes': f'{TOP} Snow covered sharp mountain ridges and blue glaciers of the high Andes, long ochre valleys with terraces, one perfect round snow volcano crater, hard low sun with long blue shadows.',
    'view_lake': f'{TOP} A swollen milky turquoise glacial lake held back by a thin grey rock dam, high in snowy mountains, below it a narrow valley with a small town of red roofs and a road, long shadows.',
    'view_coast': f'{TOP} A desert coastline of pale ochre dunes meets a deep blue ocean, rows of white wave lines, a small island with sea birds colony, streaks of fog, green river valley cutting the desert.',
    'view_hurricane': f'{TOP} A gigantic white spiral hurricane with a small dark perfectly round eye over a deep indigo ocean, the arms of cloud curl around, lightning flashes inside the clouds.',
    'view_craters': f'{TOP} The grey surface of the Moon, hundreds of craters of all sizes, one very large crater with a central peak, extremely low sunlight, long black shadows, bone and grey tones.',
    'view_impact': f'{TOP} The grey surface of the Moon near its south pole, black shadowed craters, one small brand new crater with brilliant white rays of fresh dust bursting out in all directions.',
    'view_nebula': 'Deep space seen by a telescope, a huge dark pillar shaped nebula in rust red and indigo, thousands of stars, dust lanes.',
    'view_supernova': 'Deep space seen by a telescope, a large tilted spiral galaxy in ochre and indigo, in one of its arms a single star explodes with a brilliant white cross shaped glare, black sky with faint stars.',
    'view_valles': f'{TOP} The surface of Mars, an immense canyon system with branching dark cliffs crosses rust red plains, landslides, a few craters, long shadows.',
    'view_dust': f'{TOP} The surface of Mars, a gigantic rolling wall of ochre dust storm swallows the red cratered plains, its front curls like a wave, one volcano summit still rises above the dust.',
    # ---- behind the spacecraft
    'limb_earth': 'View from low orbit: the wide curved horizon of the Earth fills the lower half, snowy Andes mountains, desert coast and blue Pacific ocean below thin clouds, a glowing blue band of atmosphere, above it only empty black space with small stars. No spacecraft, no satellite.',
    'limb_moon': 'View from low lunar orbit: the wide curved horizon of the grey cratered Moon fills the lower half, long black shadows, above it only empty black space, a small blue Earth far away. No spacecraft.',
    'limb_mars': 'View from low orbit of Mars: the wide curved horizon of the rust red planet fills the lower half, canyons and craters, thin pink dusty band of atmosphere, above it only empty black space with small stars. No spacecraft.',
    'limb_deep': 'Empty deep space, very dark, the milky way as a faint band of indigo and rust dust, a tiny blue Earth and a tinier grey Moon far away in the lower left corner, small stars. No spacecraft.',
    # ---- the notebook where every flight ends
    'page_open': 'An old open notebook seen exactly from straight above, it fills the whole picture, both wide pages are completely empty aged yellowish paper with soft stains and worn edges, dark leather cover edge, on a dark wooden table, a red thread bookmark in the spine, warm lamp light from the top left, deep shadows in the corners. Empty pages, nothing written, nothing drawn.',
    # ---- the last page: what waits
    'next_thread': 'An astronaut seen from behind floats very far from a small damaged satellite above the dark curved Earth at night, only a thin bright red cord ties them, immense black space, loneliness.',
    'next_station': 'Inside a dark abandoned space station module, a round closed metal hatch at the end of the corridor, frost on its small window, floating dust and one floating glove, a weak torch light on the hatch, ominous.',
    'next_shadow': 'The surface of the Moon, a single line of astronaut boot prints goes from the viewer to the edge of a completely black shadow and stops there, low sunlight, tiny blue Earth above the horizon, ominous.',
    'next_cargo': 'A small cargo spacecraft with round solar panels approaches a big space station above the curved Earth at sunrise, one single window of the station is lit.',
    'next_alone': 'The red desert of Mars at dusk, very small and far a lone astronaut stands beside a half buried white habitat with one lamp lit, immense empty dunes, two small moons, loneliness.',
    'next_breath': 'The surface of Mars at night, a small machine with golden box and pipes breathes out a white cloud of vapour in the lamp light, tanks, cables, red rocks, starry sky.',
    # ---- Flight 4, inside the capsule. Nobody's face is seen: the player chooses who goes
    'lift_cabin': 'Inside a small crew capsule, seen from behind the two seats: two astronauts in white pressure suits and round white helmets, strapped side by side, seen from the back, only helmets and shoulders at the bottom of the picture. In front of them a dark instrument panel with small amber lamps and round dials, above it two big wide windows with thick riveted dark frames. Both windows are filled with one single flat pure bright green colour like a green screen, nothing else is seen through them. Cables, pipes and switches overhead.',
    'lift_faces': 'Inside a small crew capsule during launch, two astronauts strapped side by side in their seats look straight at us, white pressure suits with orange straps, closed round helmets with dark golden mirror visors that hide their faces and reflect a sunrise, gloved hands grip the armrests, warm dawn light from the left, deep shadows, hoses and cables, tense.',
    'lift_switch': 'Close frontal view of the crowded wall of an old space capsule, dozens of small grey switches, round dials, valves, pipes and cables, and in the upper left one single big bright red lever switch inside a yellow and black striped frame. Everything evenly lit, everything in focus, nothing else is red.',
    'lift_engine': 'The tail of a white rocket in flight seen from close below against a dark indigo sky: three big bronze engine bells side by side breathe long bright orange flames, the engine bell in the middle glows white hot and is cracked, sparks fly from it.',
    'lift_lever': 'Extreme close view inside a dark space capsule: the white gloved hand of an astronaut grips one big yellow lever with black stripes on a dark metal panel with bolts, amber light from the right, dust in the air, tense.',
    'lift_drop': 'High above the curved Earth, seen from above: an empty white rocket tube, open and hollow at its upper end like a pipe, with round engine bells at its lower end, tumbles and falls away towards the desert coast far below, spinning, trailing white gas and glittering pieces of ice. The tube has no nose, no wings, no flame, its engines are off.',
    'lift_orbit': 'Inside a small dark space capsule in orbit, two astronauts in white suits without helmets seen from behind, dark hair floating, look through one big round window at the blue curved Earth and a thin line of sunrise. A pencil, a loose strap and a small golden bird figurine float in the cabin, calm, silence.',
    'lift_sky': 'High in the sky at dawn among huge towering clouds with ink outlines, the snowy summits of volcanoes stick out of the sea of clouds far below, orange and violet light, deep indigo sky above with the first stars. No aircraft, no people.',
    'lift_storm': 'Inside a huge dark violet and indigo storm cloud, towering walls of cloud with ink outlines, forked white lightning between them, rain, no ground, no aircraft, ominous.',
    'lift_fall': 'A small burnt cone shaped space capsule comes down under three big round orange and white striped parachutes to a calm ocean at dawn, far above a torn trail of smoke in the sky, a small rescue boat waits.',
}


def graph(prompt, seed, name):
    n = lambda k, **i: {'class_type': k, 'inputs': i}
    return {
        '1': n('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default'),
        '2': n('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2'),
        '3': n('VAELoader', vae_name='ae.safetensors'),
        '4': n('ModelSamplingAuraFlow', model=['1', 0], shift=3.0),
        '5': n('CLIPTextEncode', clip=['2', 0], text=prompt),
        '6': n('ConditioningZeroOut', conditioning=['5', 0]),
        '7': n('EmptySD3LatentImage', width=W, height=H, batch_size=1),
        '8': n('KSampler', model=['4', 0], positive=['5', 0], negative=['6', 0], latent_image=['7', 0], seed=seed, steps=9, cfg=1.0, sampler_name='res_multistep', scheduler='simple', denoise=1.0),
        '9': n('VAEDecode', samples=['8', 0], vae=['3', 0]),
        '10': n('SaveImage', images=['9', 0], filename_prefix=f'paulet/{name}'),
    }


def call(path, body=None):
    req = urllib.request.Request(URL + path, json.dumps(body).encode() if body else None, {'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req).read())


if __name__ == '__main__':
    comfy, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for arg in sys.argv[3:] or SHOTS:
        name, _, seed = arg.partition(':')
        began = time.time()
        pid = call('/prompt', {'prompt': graph(f'{SHOTS[name]} {INK}', int(seed or 11), name)})['prompt_id']
        while pid not in (done := call(f'/history/{pid}')):
            time.sleep(1)
        if done[pid]['status']['status_str'] == 'error':
            sys.exit(json.dumps(done[pid]['status'])[:900])
        im = done[pid]['outputs']['10']['images'][0]
        shutil.copy(comfy / 'output' / im['subfolder'] / im['filename'], out / f'{name}{"_" + seed if seed else ""}.png')
        print(name, f'{time.time() - began:.0f} s', flush=True)
