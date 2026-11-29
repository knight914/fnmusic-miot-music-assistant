import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const tmp=await fs.mkdtemp('/tmp/ma-generic-');
await build({entryPoints:['src/ma/music.ts','src/ma/backend.ts'],outdir:tmp,bundle:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'}});
const {MAMusicService,naturalMA}=await import(`${tmp}/music.mjs`);
const {MABackend}=await import(`${tmp}/backend.mjs`);
const msg=text=>({account_id:'a',device_id:'d',message:{response:{answer:[{question:text}]}}});
test('generic prefixes and bounded decoration preserve arbitrary titles',()=>{
 for(const p of ['播放','放','放首','放一首','来首','来一首','听','我想听','听一首']) {
  for(const title of ['合成的标题','歌曲标题','情歌','歌曲','歌']) {
   assert.equal(naturalMA(p+'《'+title+'》').params.name,title);
  }
  for(const body of ['《合成的标题》歌曲','歌曲《合成的标题》','合成的标题 歌曲','合成的标题这首歌']) assert.equal(naturalMA(p+body).params.name,'合成的标题');
  assert.equal(naturalMA(p+'情歌').params.name,'情歌');
  assert.equal(naturalMA(p+'合成歌曲').params.name,'合成歌曲');
 }
});
test('artist grammar is explicit, author ambiguity and nonmusic are rejected',()=>{
 for(const p of ['播放','放','放首','放一首','来首','来一首','听','我想听']) for(const suffix of ['的歌','的歌曲','的音乐']) {
  assert.equal(naturalMA(p+'合成艺人'+suffix).action,'play_artist');
  assert.equal(naturalMA(p+'歌手合成艺人'+suffix).params.artist,'合成艺人');
 }
 for(const text of ['播放','放','来首','我想听','听','放一首','播放歌曲','放合成作者','听新闻','播放视频','放到桌上','放下手机','听你说','我想听天气怎么样','播放闹钟','今天下雨吗']) assert.equal(naturalMA(text),null,text);
 assert.equal(naturalMA('播放《合成的歌》').action,'play_song');
});
test('artist request uses artist search and artist_tracks, never title search; stale aborts',async()=>{
 const calls=[];const rpc={close(){},async request(cmd,args){calls.push([cmd,args]);if(cmd==='music/search')return {artists:[{name:'合成艺人',uri:'library://artist/2'}]};if(cmd==='music/artists/artist_tracks')return [{name:'演示曲',uri:'p://track/4',artists:[{name:'其他'}]},{name:'演示曲',uri:'p://track/3',artists:[{name:'合成艺人'}]}];throw Error('no playback in tests');}};
 const b=new MABackend(rpc,{accountId:'a',deviceId:'d',playerId:'p'});let executed;
 b.execute=async(...args)=>{executed=args;};
 const m=new MAMusicService({getVoiceCommands:async()=>[]},b);m.setEnabled(true);
 await m.handleMessage(msg('播放歌手合成艺人的歌'),{skipAIAnalysis:true});
 assert.deepEqual(calls.map(x=>x[0]),['music/search','music/artists/artist_tracks']);
 assert.deepEqual(calls[0][1].media_types,['artist']);
 assert.deepEqual(calls[1][1],{item_id:'2',provider_instance_id_or_domain:'library'});
 assert.equal(executed[4],'p://track/3');
});
test('ambiguous artist, unavailable tracks, mismatched artist never execute',async()=>{
 for(const mode of ['ambiguous','unavailable','mismatch']) {
  let wrote=false;const b={close(){},search:async()=>mode==='ambiguous'?[{name:'X',uri:'p://artist/1'},{name:'X',uri:'p://artist/2'}]:[{name:'X',uri:'p://artist/1'}],artistTracks:async()=>[{name:'T',uri:'p://track/1',available:mode!=='unavailable',artists:[{name:mode==='mismatch'?'Y':'X'}]}],execute:async()=>{wrote=true;}};
  const m=new MAMusicService({getVoiceCommands:async()=>[]},b);m.setEnabled(true);
  await assert.rejects(m.handleMessage(msg('播放X的歌'),{skipAIAnalysis:true}),/ambiguous_ma_artists|ma_not_found/);assert.equal(wrote,false);
 }
});
test('artist read becoming stale never fetches tracks or writes',async()=>{
 let active=true, tracks=0,writes=0;
 const b={close(){},search:async()=>{active=false;return [{name:'X',uri:'p://artist/1'}];},artistTracks:async()=>{tracks++;return [];},execute:async()=>{writes++;}};
 const m=new MAMusicService({getVoiceCommands:async()=>[]},b);m.setEnabled(true);
 await m.handleMessage(msg('播放X的歌'),{skipAIAnalysis:true,current:()=>active});
 assert.equal(tracks,0);assert.equal(writes,0);
});
