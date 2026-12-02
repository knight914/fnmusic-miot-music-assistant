"""Native image smoke only; not HAOS/Ingress end-to-end verification."""
import json
import os
import subprocess
import time


def docker(*args):
    return subprocess.check_output(['docker', *args], text=True).strip()


name = 'ha-addon-smoke'
try:
    docker('run', '-d', '--name', name, '--network', 'none', os.environ['IMAGE'])
    for restart in range(2):
        for attempt in range(40):
            logs = docker('logs', name)
            if '[ha-addon] ingress ready' in logs:
                break
            if docker('inspect', '-f', '{{.State.Running}}', name) != 'true':
                raise RuntimeError('container exited: ' + logs)
            time.sleep(1)
        else:
            raise RuntimeError('startup timeout')
        docker('exec', name, 'node', '--input-type=module', '-e', '''
import fs from 'node:fs';
import assert from 'node:assert/strict';
const cfg=JSON.parse(fs.readFileSync('/data/addon/setup.json'));
assert.equal(cfg.enabled,false);assert.equal(cfg.token,'');assert.equal(cfg.mapping,null);
assert.equal(fs.statSync('/data/addon/setup.json').mode & 0o777,0o600);
assert.equal(fs.statSync('/data/addon').mode & 0o777,0o700);
const r=await fetch('http://127.0.0.1:8099/');assert.equal(r.status,403);
const forged=await fetch('http://127.0.0.1:8099/',{headers:{'X-Forwarded-For':'172.30.32.2'}});
assert.equal(forged.status,403);
console.log('PASS empty config, disabled listener, permissions, rejected forged ingress');
''')
        if restart == 0:
            docker('restart', name)
            time.sleep(3)
    print('PASS native container start/restart with network disabled; no HAOS or playback claim')
finally:
    subprocess.run(['docker', 'rm', '-f', name], check=False)
