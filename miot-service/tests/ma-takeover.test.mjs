import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
const tmp=await mkdtemp('/tmp/takeover-');
await build({entryPoints:['src/ma/backend.ts'],outfile:`${tmp}/b.mjs`,bundle:true,platform:'node',format:'esm'});
const {MABackend}=await import(`${tmp}/b.mjs`);
const target={accountId:'a',deviceId:'d',playerId:'up95795c6b'};
function fixture(mode='old') {
 let current=true, stopped=false, reads=0; const calls=[];
 const rpc={close(){},async request(c,a,guard){if(guard&&!guard())throw Error('stale_request');calls.push(c);
 if(c==='players/get')return {available:true,group_members:mode==='group'?['x','y']:[]};
 if(c==='player_queues/get_active_queue'){reads++;return {queue_id:target.playerId,current_index:0,current_item:{queue_item_id:'old'},items:mode==='changed'&&stopped?4:3,state:mode==='never_idle'?'playing':stopped?'idle':mode==='disconnected'?'idle':'playing'};}
 if(c==='player_queues/stop'){if(mode==='fail')throw Error('ma_timeout_unknown');stopped=true;if(mode==='cancel')current=false;}
 if(c==='player_queues/play_media')assert.ok(stopped);
 }};
 return {backend:new MABackend(rpc,target),ctx:{current:()=>current},calls};
}
for(const mode of ['old','disconnected'])test(`${mode}: stop then idle read then play; no clear`,async()=>{const f=fixture(mode);await f.backend.execute('a','d','play',f.ctx,'library://track/1');assert.deepEqual(f.calls.filter(x=>/\/(stop|play_media|clear)$/.test(x)),['player_queues/stop','player_queues/play_media']);assert.ok(f.calls.lastIndexOf('player_queues/get_active_queue')>f.calls.indexOf('player_queues/stop'));});
for(const [mode,error] of [['never_idle','ma_takeover_not_idle'],['fail','ma_timeout_unknown'],['cancel','stale_request'],['changed','queue_changed'],['group','ma_takeover_shared_player']])test(`${mode}: abort without play or retry`,async()=>{const f=fixture(mode);await assert.rejects(f.backend.execute('a','d','play',f.ctx,'library://track/1'),new RegExp(error));assert.equal(f.calls.includes('player_queues/play_media'),false);assert.ok(f.calls.filter(x=>x==='player_queues/stop').length<=1);});
test('invalid URI never stops',async()=>{const f=fixture();await assert.rejects(f.backend.execute('a','d','play',f.ctx,'invalid'));assert.equal(f.calls.includes('player_queues/stop'),false);});
