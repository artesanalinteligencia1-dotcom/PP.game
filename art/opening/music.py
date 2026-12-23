"""The music of the opening film, composed on this PC by ACE-Step (MIT licence, no cost).

ACE-Step's API server has to be listening on 127.0.0.1:8001. Run: python art/opening/music.py <out folder>
Output: <out>/music_A.wav and music_B.wav (two takes; cut.py uses the one it is given).
"""
import json, sys, time, urllib.request
from pathlib import Path

URL = 'http://127.0.0.1:8001'
PROMPT = ('dark andean mystery, lonely charango arpeggio, low bowed cello, breathing quena flute far away, deep soft frame drum like a slow heartbeat, '
          'candlelight, awe turning into dread, instrumental, cinematic underscore for a narrated film, no vocals, steady dynamics, warm analog recording, leaves space for a narrator')


def call(path, body):
    req = urllib.request.Request(URL + path, json.dumps(body).encode(), {'Content-Type': 'application/json'})
    j = json.loads(urllib.request.urlopen(req, timeout=120).read())
    if isinstance(j, dict) and j.get('error'):
        sys.exit(str(j['error']))
    return j.get('data', j) if isinstance(j, dict) else j


out = Path(sys.argv[1])
task = call('/release_task', {'prompt': PROMPT, 'lyrics': '[inst]', 'audio_duration': 50.0, 'batch_size': 2, 'thinking': True, 'vocal_language': 'unknown', 'audio_format': 'wav',
                              'inference_steps': 8, 'model': 'acestep-v15-xl-turbo', 'bpm': 66, 'key_scale': 'D minor'})['task_id']
while not (r := call('/query_result', {'task_id_list': [task]})[0])['status']:
    time.sleep(2)
if r['status'] == 2:
    sys.exit(str(r)[:400])
takes = json.loads(r['result']) if isinstance(r['result'], str) else r['result']
for name, take in zip('AB', takes):
    urllib.request.urlretrieve(URL + take['file'], out / f'music_{name}.wav')
print('ok')
