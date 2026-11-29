import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const temp = await fs.mkdtemp('/tmp/fnmusic-ma-test-');
await build({entryPoints:['src/ma/backend.ts'],outfile:`${temp}/backend.mjs`,bundle:true,platform:'node',format:'esm'});
await build({entryPoints:['src/ma/music.ts'],outfile:`${temp}/music.mjs`,bundle:true,platform:'node',format:'esm'});
const {MABackend} = await import(`${temp}/backend.mjs`);
const {MAMusicService,fixedMA} = await import(`${temp}/music.mjs`);
const target={accountId:'a',deviceId:'d',playerId:'p'};
const ctx={current:()=>true};
const queue=()=>({queue_id:'active-not-player',current_index:2,current_item:{queue_item_id:'c'},items:3,elapsed_time:99,ended:false});
function fake(overrides={}) {
 const calls=[]; const rpc={close(){},async request(c,a,current){calls.push([c,a]);if(current&&!current())throw Error('stale_request');if(overrides[c])return overrides[c](a);if(c==='players/get')return {available:true};if(c==='player_queues/get_active_queue')return queue();if(c==='player_queues/items')return [{queue_item_id:'b'},{queue_item_id:'c'}];if(c==='music/search')return {tracks:[{uri:'library://track/7',name:'x'}],playlists:[{uri:'library://playlist/2',name:'l'}]};return null;}};
 return {calls,backend:new MABackend(rpc,target)};
}
const writes=x=>x.calls.filter(([c])=>/\/(play_media|play_index|pause|stop|next|resume|previous|seek)$/.test(c));
test('pause stop resume next each target active queue, no clear',async()=>{for(const action of ['pause','stop','resume','next']){const x=fake();await x.backend.execute('a','d',action,ctx);assert.deepEqual(writes(x),[[`player_queues/${action}`,{queue_id:'active-not-player'}]]);}});
test('strict previous at 99 seconds selects preceding item ID, never native previous/seek',async()=>{const x=fake();await x.backend.execute('a','d','previous',ctx);assert.deepEqual(writes(x),[['player_queues/play_index',{queue_id:'active-not-player',index:'b'}]]);});
test('previous first item fails closed',async()=>{const x=fake({'player_queues/get_active_queue':()=>({...queue(),current_index:0})});await assert.rejects(x.backend.execute('a','d','previous',ctx),/no_previous_item/);assert.equal(writes(x).length,0);});
test('queue changed during previous does not write',async()=>{let reads=0;const x=fake({'player_queues/get_active_queue':()=>({...queue(),items:++reads===1?3:4})});await assert.rejects(x.backend.execute('a','d','previous',ctx),/queue_changed/);assert.equal(writes(x).length,0);});
test('resume rejects ended or empty queue, no replay',async()=>{for(const q of [null,{...queue(),ended:true},{...queue(),current_item:null}]){const x=fake({'player_queues/get_active_queue':()=>q});await assert.rejects(x.backend.execute('a','d','resume',ctx));assert.equal(writes(x).length,0);}});
test('unmapped and stale commands never write',async()=>{const x=fake();await assert.rejects(x.backend.execute('wrong','d','stop',ctx),/unmapped/);await assert.rejects(x.backend.execute('a','d','stop',{current:()=>false}),/stale/);assert.equal(x.calls.length,0);});
test('play uses MA URI unchanged and replace',async()=>{const x=fake();await x.backend.execute('a','d','play',ctx,'provider://track/a:b');assert.deepEqual(writes(x)[0],['player_queues/play_media',{queue_id:'active-not-player',media:['provider://track/a:b'],option:'replace'}]);});
test('non-idempotent timeout reads status once, never retries',async()=>{const x=fake({'player_queues/next':()=>{throw Error('ma_timeout_unknown')}});await assert.rejects(x.backend.execute('a','d','next',ctx),/timeout/);assert.equal(writes(x).length,1);assert.equal(x.calls.filter(([c])=>c==='player_queues/get_active_queue').length,2);});
test('known pause/stop mixed legacy words are split',()=>{for(const s of ['暂停','暂停音乐','停一下','pause'])assert.equal(fixedMA(s),'pause');for(const s of ['停止','别播了','stop'])assert.equal(fixedMA(s),'stop');assert.equal(fixedMA('关机'),undefined);});
const message=text=>({account_id:'a',device_id:'d',device_name:'test',message:{timestamp_ms:Date.now(),response:{answer:[{question:text}]}}});
const config={getVoiceCommands:async()=>[],getAIConfig:async()=>({enabled:false})};
test('song and playlist search through MA configured providers',async()=>{for(const text of ['播放x','播放歌单l']){const x=fake();const m=new MAMusicService(config,x.backend);m.setEnabled(true);assert.equal(await m.handleMessage(message(text),ctx),true);const s=x.calls.find(([c])=>c==='music/search');assert.equal(s[1].providers,undefined);assert.equal(s[1].library_only,false);assert.equal(writes(x).length,1);}});
test('same title different artists follows MA ranking',async()=>{const x=fake({'music/search':()=>({tracks:[{uri:'x://1',name:'x',artists:[{name:'A'}]},{uri:'x://2',name:'x',artists:[{name:'B'}]}]})});const m=new MAMusicService(config,x.backend);m.setEnabled(true);assert.equal(await m.handleMessage(message('播放x'),ctx),true);assert.deepEqual(writes(x),[['player_queues/play_media',{queue_id:'active-not-player',media:['x://1'],option:'replace'}]]);});
test('new stop invalidates song lookup before write',async()=>{let valid=true;const x=fake({'music/search':()=>{valid=false;return {tracks:[{uri:'x://1'}]}}});const m=new MAMusicService(config,x.backend);m.setEnabled(true);await m.handleMessage(message('播放x'),{current:()=>valid});assert.equal(writes(x).length,0);});
test('AI controls use same pause stop backend',async()=>{for(const action of ['pause','stop']){const x=fake();const m=new MAMusicService(config,x.backend,{analyze:async()=>({action,params:{},confidence:'high'})});m.setEnabled(true);await m.handleMessage(message('请帮忙操作一下'),ctx);assert.equal(writes(x)[0][0],`player_queues/${action}`);}});
test('unsupported action never falls back',async()=>{const x=fake();await assert.rejects(x.backend.execute('a','d','favorite',ctx),/unsupported/);assert.equal(writes(x).length,0);});
process.on('exit',()=>{});

await build({entryPoints:['src/voicecmd/dispatcher.ts'],outfile:`${temp}/dispatcher.mjs`,bundle:true,platform:'node',format:'esm'});
const {VoiceDispatcher}=await import(`${temp}/dispatcher.mjs`);
globalThis.songloft={log:{info(){},warn(){}}};
const wait=()=>new Promise(r=>setTimeout(r,25));
test('original dispatcher deduplicates controls and does not invoke chat',async()=>{
 const x=fake();const cfg={...config,getChatConfig:async()=>({enabled:true,require_trigger:true,fallback_enabled:false,trigger_words:['问你'],bypass_native_commands:true})};
 const m=new MAMusicService(cfg,x.backend);m.setEnabled(true);let chats=0;
 const chat={status:()=>({phase:'completed',followup_until:0}),cancel:async()=>{},interruptForRouting:async()=>undefined,submit:async()=>{chats++}};
 const d=new VoiceDispatcher(cfg,m,chat,{setOnDeviceControl(){},invalidate(){}});
 const msg=message('暂停');msg.message.request_id='same';d.submit(msg);d.submit(msg);await wait();assert.equal(writes(x).length,1);assert.equal(chats,0);d.close();
});
test('native commands and unmatched speech never restore or TTS',async()=>{
 const x=fake();const cfg={...config,getChatConfig:async()=>({enabled:false,trigger_words:[],bypass_native_commands:true})};
 let ai=0;const m=new MAMusicService(cfg,x.backend,{analyze:async()=>{ai++;return null}});m.setEnabled(true);
 const d=new VoiceDispatcher(cfg,m,{status:()=>({phase:'completed',followup_until:0}),cancel:async()=>{},interruptForRouting:async()=>undefined,submit:async()=>{throw Error('tts_forbidden')}},{setOnDeviceControl(){},invalidate(){}});
 d.submit(message('今天天气怎么样'));await wait();assert.equal(writes(x).length,0);d.close();
});
test('main MA branch precedes all legacy constructors and runtime has no player import',async()=>{
 const main=await fs.readFile('src/main.ts','utf8');assert.ok(main.indexOf("if (mode === 'ma')")<main.indexOf('new IndexingManager('));
 const runtime=await fs.readFile('src/ma/runtime.ts','utf8');for(const name of ['PlaylistManagerMap','IndexingManager','PlaybackCoordinator','SpeechService','DLNAReceivers','TaskExecutor'])assert.equal(runtime.includes(`new ${name}(`),false);
});
