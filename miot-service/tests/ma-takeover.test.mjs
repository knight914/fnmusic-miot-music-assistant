import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {after} from 'node:test';
const tmp=await mkdtemp('/tmp/takeover-');
after(()=>rm(tmp,{recursive:true,force:true}));
await build({entryPoints:['src/ma/backend.ts'],outfile:`${tmp}/b.mjs`,bundle:true,platform:'node',format:'esm'});
const {MABackend}=await import(`${tmp}/b.mjs`);
function fixture(mode='old',playerId='fixture-speaker-a',takeover='stop_idle_play') {
 const target={accountId:'fixture-account',deviceId:'fixture-device',playerId};
 let current=true, stopped=false; const calls=[];
 const rpc={close(){},async request(c,a,guard){if(guard&&!guard())throw Error('stale_request');calls.push(c);
 if(a?.player_id)assert.equal(a.player_id,playerId);
 if(a?.queue_id)assert.equal(a.queue_id,playerId);
 if(c==='players/get')return {available:true,synced_to:mode==='synced'?'fixture-leader':null,group_members:mode==='group'?['fixture-member-a','fixture-member-b']:[]};
 if(c==='player_queues/get_active_queue')return {queue_id:mode==='shared'?'fixture-shared-queue':playerId,current_index:0,current_item:{queue_item_id:'old'},items:mode==='changed'&&stopped?4:3,state:mode==='never_idle'?'playing':stopped?'idle':mode==='disconnected'?'idle':'playing'};
 if(c==='player_queues/stop'){if(mode==='fail')throw Error('ma_timeout_unknown');stopped=true;if(mode==='cancel')current=false;}
 if(c==='player_queues/play_media'&&takeover==='stop_idle_play')assert.ok(stopped);
 }};
 return {backend:new MABackend(rpc,target,takeover),ctx:{current:()=>current},calls,rpc,target};
}
const play=f=>f.backend.execute('fixture-account','fixture-device','play',f.ctx,'library://track/1');
for(const player of ['fixture-speaker-a','fixture-other-provider-b']) {
 for(const mode of ['old','disconnected'])test(`${player} ${mode}: opt-in stop then idle then play; no clear`,async()=>{const f=fixture(mode,player);await play(f);assert.deepEqual(f.calls.filter(x=>/\/(stop|play_media|clear)$/.test(x)),['player_queues/stop','player_queues/play_media']);assert.ok(f.calls.lastIndexOf('player_queues/get_active_queue')>f.calls.indexOf('player_queues/stop'));});
 test(`${player}: none does not stop or clear`,async()=>{const f=fixture('old',player,'none');await play(f);assert.deepEqual(f.calls.filter(x=>/\/(stop|play_media|clear)$/.test(x)),['player_queues/play_media']);});
 test(`${player}: omitted mode defaults to none`,async()=>{const f=fixture('old',player,'none');f.backend=new MABackend(f.rpc,f.target);await play(f);assert.equal(f.calls.includes('player_queues/stop'),false);});
}
for(const [mode,error] of [['never_idle','ma_takeover_not_idle'],['fail','ma_timeout_unknown'],['cancel','stale_request'],['changed','queue_changed'],['group','ma_takeover_shared_player'],['synced','ma_takeover_shared_player'],['shared','ma_takeover_shared_queue']])test(`${mode}: abort without play or retry`,async()=>{const f=fixture(mode);await assert.rejects(play(f),new RegExp(error));assert.equal(f.calls.includes('player_queues/play_media'),false);assert.ok(f.calls.filter(x=>x==='player_queues/stop').length<=1);if(['group','synced','shared'].includes(mode))assert.equal(f.calls.includes('player_queues/stop'),false);});
test('invalid URI never stops',async()=>{const f=fixture();await assert.rejects(f.backend.execute('fixture-account','fixture-device','play',f.ctx,'invalid'));assert.equal(f.calls.includes('player_queues/stop'),false);});
test('unmapped device never reaches transport',async()=>{const f=fixture();await assert.rejects(f.backend.execute('other-account','other-device','play',f.ctx,'library://track/1'),/unmapped_device/);assert.deepEqual(f.calls,[]);});
test('unknown mode fails closed',()=>{const f=fixture();assert.throws(()=>new MABackend(f.rpc,f.target,'invalid'),/invalid_ma_takeover_mode/);});
