import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function fixture(fn){const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ha-context-test-'));try{
 fs.mkdirSync(path.join(tmp,'scripts'));
 fs.copyFileSync(path.join(root,'scripts/verify-ha-addon.mjs'),path.join(tmp,'scripts/verify-ha-addon.mjs'));
 fs.cpSync(path.join(root,'xiaomi_speaker_ma'),path.join(tmp,'xiaomi_speaker_ma'),{recursive:true});
 fs.cpSync(path.join(tmp,'xiaomi_speaker_ma/app'),path.join(tmp,'miot-service'),{recursive:true});
 for(const f of ['LICENSE','LICENSE.upstream','LICENSE.ws','NOTICE.md','repository.yaml'])fs.copyFileSync(path.join(root,f),path.join(tmp,f));
 fs.mkdirSync(path.join(tmp,'docs'));
 fs.copyFileSync(path.join(root,'docs/HA_APP_STORE_COMPLETE_INSTALL.md'),path.join(tmp,'docs/HA_APP_STORE_COMPLETE_INSTALL.md'));
 const run=(args=[])=>spawnSync(process.execPath,[path.join(tmp,'scripts/verify-ha-addon.mjs'),...args],{encoding:'utf8'});
 fn(tmp,run);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}}
test('self-contained context passes without parent checkout dependencies',()=>fixture((tmp,run)=>assert.equal(run().status,0)));
test('stale staged source fails closed',()=>fixture((tmp,run)=>{fs.appendFileSync(path.join(tmp,'xiaomi_speaker_ma/app/host/ha-addon.mjs'),'\n// drift\n');const p=run();assert.notEqual(p.status,0);assert.match(p.stderr,/stale context content/);}));
test('state or credential candidate in context is rejected',()=>fixture((tmp,run)=>{fs.writeFileSync(path.join(tmp,'xiaomi_speaker_ma/storage.json'),'{}');const p=run();assert.notEqual(p.status,0);assert.match(p.stderr,/credential candidates/);}));
test('Docker COPY cannot escape context',()=>fixture((tmp,run)=>{fs.appendFileSync(path.join(tmp,'xiaomi_speaker_ma/Dockerfile'),'\nCOPY ../private /private\n');const p=run();assert.notEqual(p.status,0);assert.match(p.stderr,/COPY escapes context/);}));
test('symlinks cannot escape staged context',()=>fixture((tmp,run)=>{fs.symlinkSync('/tmp',path.join(tmp,'xiaomi_speaker_ma/external'));const p=run();assert.notEqual(p.status,0);assert.match(p.stderr,/symlink forbidden/);}));
test('production engine cannot be selected implicitly',()=>fixture((tmp,run)=>{const p=run(['--docker-build']);assert.notEqual(p.status,0);assert.match(p.stderr,/explicit --non-production-engine assertion required/);}));
