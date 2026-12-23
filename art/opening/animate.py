"""Gives motion to the still illustrations of the opening film, on this PC (ComfyUI + Wan 2.2 image-to-video, no cost).

ComfyUI has to be listening on 127.0.0.1:8188. Run: python art/opening/animate.py <comfy folder> <out folder> [shot ...]
Each shot starts from the drawing itself (src/assets/story) and only adds movement. Output: <out>/<shot>/f000.png …
"""
import json, os, shutil, sys, time, urllib.request
from pathlib import Path
from PIL import Image

URL = 'http://127.0.0.1:8188'
STORY = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'story'
W, H, FRAMES = 1024, 576, 81  # 5 s at 16 fps
STYLE = 'Graphic novel illustration, ink outlines and flat painted colour, same drawing style in every frame.'
NEG = 'photorealistic, 3d render, blurry, distorted face, extra limbs, deformed hands, text, watermark, subtitles, logo, jitter, flicker, low quality, new people'
SHOTS = {
    'workshop': 'Slow push in towards the brass engine. The blue flame roars, pulses and spits sparks, smoke rolls up to the beams, the lamps swing slightly, the two mechanics flinch and lean back from the heat.',
    'notebook': 'Slow push in towards the old open notebook. Its pages tremble and one page turns by itself, golden dust rises from the paper, the robot condor slowly turns its head to the viewer and its amber eyes glow brighter.',
    'build': 'Slow camera arc to the right. The woman and the man tighten the golden mirror, it turns a little and a warm reflection slides across the workshop, dust floats in the window light.',
    'blast': 'Handheld camera. The rocket in the sky breaks apart, the fireball grows and lights the four faces orange, burning pieces fall, the people step back from the window in horror.',
    'lander': 'Very slow push in towards the lunar lander. Nothing moves on the grey ground. The Earth hangs still. A long shadow slowly slides across the dust towards the lander.',
    'pad': 'Seen from the roof at night, the distant rocket ignites and rises slowly over the volcano on a column of orange fire, its light sweeps across the desert and over the four people, hair and scarf move in the wind, the robot condor follows it with its head.',
}


def graph(img, prompt, seed):
    n = lambda k, **i: {'class_type': k, 'inputs': i}
    wan = 'wan2.2_i2v_%s_noise_14B_fp8_scaled.safetensors'
    fast = 'wan2.2_i2v_lightx2v_4steps_lora_v1_%s_noise.safetensors'
    sample = dict(noise_seed=seed, steps=4, cfg=1.0, sampler_name='euler', scheduler='simple', positive=['12', 0], negative=['12', 1])
    return {
        '1': n('UNETLoader', unet_name=wan % 'high', weight_dtype='default'),
        '2': n('UNETLoader', unet_name=wan % 'low', weight_dtype='default'),
        '3': n('LoraLoaderModelOnly', model=['1', 0], lora_name=fast % 'high', strength_model=1.0),
        '4': n('LoraLoaderModelOnly', model=['2', 0], lora_name=fast % 'low', strength_model=1.0),
        '5': n('ModelSamplingSD3', model=['3', 0], shift=5.0),
        '6': n('ModelSamplingSD3', model=['4', 0], shift=5.0),
        '7': n('CLIPLoader', clip_name='umt5_xxl_fp8_e4m3fn_scaled.safetensors', type='wan'),
        '8': n('CLIPTextEncode', clip=['7', 0], text=prompt),
        '9': n('CLIPTextEncode', clip=['7', 0], text=NEG),
        '10': n('VAELoader', vae_name='wan_2.1_vae.safetensors'),
        '11': n('LoadImage', image=img),
        '12': n('WanImageToVideo', positive=['8', 0], negative=['9', 0], vae=['10', 0], width=W, height=H, length=FRAMES, batch_size=1, start_image=['11', 0]),
        '13': n('KSamplerAdvanced', model=['5', 0], add_noise='enable', latent_image=['12', 2], start_at_step=0, end_at_step=2, return_with_leftover_noise='enable', **sample),
        '14': n('KSamplerAdvanced', model=['6', 0], add_noise='disable', latent_image=['13', 0], start_at_step=2, end_at_step=10000, return_with_leftover_noise='disable', **sample),
        '15': n('VAEDecodeTiled', samples=['14', 0], vae=['10', 0], tile_size=512, overlap=64, temporal_size=64, temporal_overlap=8),
        '16': n('SaveImage', images=['15', 0], filename_prefix='paulet/open'),
    }


def call(path, body=None):
    req = urllib.request.Request(URL + path, json.dumps(body).encode() if body else None, {'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req).read())


comfy, out = Path(sys.argv[1]), Path(sys.argv[2])
for shot in sys.argv[3:] or SHOTS:
    began = time.time()
    Image.open(STORY / f'{shot}.webp').convert('RGB').resize((W, H), Image.LANCZOS).save(comfy / 'input' / f'paulet_{shot}.png')
    pid = call('/prompt', {'prompt': graph(f'paulet_{shot}.png', f'{SHOTS[shot]} {STYLE}', 77)})['prompt_id']
    while pid not in (done := call(f'/history/{pid}')):
        time.sleep(3)
    if done[pid]['status']['status_str'] == 'error':
        sys.exit(json.dumps(done[pid]['status'])[:900])
    (out / shot).mkdir(parents=True, exist_ok=True)
    for k, im in enumerate(i for o in done[pid]['outputs'].values() for i in o.get('images', [])):
        shutil.copy(comfy / 'output' / im['subfolder'] / im['filename'], out / shot / f'f{k:03d}.png')
    print(shot, f'{time.time() - began:.0f} s', flush=True)
