import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {safeMAWarning} from '../host/ma-log.mjs';
const tmp=await fs.mkdtemp('/tmp/ma-routing-');
await build({entryPoints:['src/ma/music.ts','src/voicecmd/dispatcher.ts'],outdir:tmp,bundle:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'}});
const {MAMusicService}=await import(`${tmp}/ma/music.mjs`);
const {VoiceDispatcher}=await import(`${tmp}/voicecmd/dispatcher.mjs`);
const fixture=q=>({account_id:'a',device_id:'d',message:{request_id:q,timestamp_ms:1700000000000,response:{answer:[{question:q,content:'好的，正在播放试听版。请在音箱应用内开通会员。'}]}}});
const cfg={getVoiceCommands:async()=>[],getChatConfig:async()=>({enabled:false,require_trigger:true,fallback_enabled:false,bypass_native_commands:true,trigger_words:[]})};
test('synthetic reply fixture reaches library search despite native bypass; failure is ma_not_found',async()=>{
 const logs=[],calls=[];globalThis.songloft={log:{info:x=>logs.push(x),warn:x=>logs.push(safeMAWarning(x))}};
 const music=new MAMusicService(cfg,{search:async(q,k)=>{calls.push([q,k]);return []},execute:async()=>{throw Error('write_forbidden')},close(){}});music.setEnabled(true);
 const d=new VoiceDispatcher(cfg,music,{status:()=>({phase:'completed',followup_until:0}),cancel:async()=>{},interruptForRouting:async()=>{},submit:async()=>{throw Error('chat_forbidden')}},{setOnDeviceControl(){},invalidate(){}});
 d.submit(fixture('播放千里之外'));await new Promise(r=>setTimeout(r,30));
 assert.deepEqual(calls,[['千里之外','track']]);assert.ok(logs.some(x=>x.includes('bypass=true')));assert.ok(logs.some(x=>x.includes('code=ma_not_found')));d.close();
});
test('synthetic Chinese control fixtures map without search or AI',async()=>{
 for(const [q,action] of [['上一首','previous'],['下一首','next'],['暂停','pause']]){
 const calls=[];const music=new MAMusicService(cfg,{search:async()=>{throw Error('search_forbidden')},execute:async(a,d,x)=>calls.push(x),close(){}},{analyze:async()=>{throw Error('ai_forbidden')}});music.setEnabled(true);
 assert.equal(await music.handleMessage(fixture(q),{skipAIAnalysis:true}),true);assert.deepEqual(calls,[action]);
 }
});
test('safe warning never includes arbitrary secrets or reply text',()=>{
 for(const x of ['secret-token','[VoiceDispatcher] failed=Error: secret-token','[VoiceDispatcher] failed=Error: ma_not_found token=secret-token'])assert.equal(safeMAWarning(x).includes('secret-token'),false);
 assert.match(safeMAWarning('[VoiceDispatcher] failed=Error: ma_rpc_rejected_5'),/code=ma_rpc_rejected_5$/);
});
