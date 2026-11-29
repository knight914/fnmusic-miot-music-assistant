import {build} from 'esbuild';import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const tmp=await fs.mkdtemp('/tmp/ma-candidates-');await build({entryPoints:['src/ma/candidates.ts','src/ma/music.ts','src/ma/backend.ts'],outdir:tmp,bundle:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'}});
const {selectMACandidate:select}=await import(`${tmp}/candidates.mjs`);
const {MAMusicService}=await import(`${tmp}/music.mjs`);const {MABackend}=await import(`${tmp}/backend.mjs`);
const song=(uri,name='千里之外',names=['周杰伦'],extra={})=>({uri,name,artists:names.map(name=>({name})),provider_mappings:[{available:true}],...extra});
test('MA order preserved across same song providers and duet artist metadata',()=>{const x=[song('a://1'),song('b://1','千里之外',['费玉清']),song('c://1','千里之外',['周杰伦','费玉清'])];assert.equal(select(x,'千里之外').uri,'a://1');assert.equal(select(x,'千里之外','费玉清').uri,'b://1');});
test('normalize title, skip unavailable and unrequested versions',()=>{const x=[song('a://live','千里之外',['周杰伦'],{version:'Live'}),song('a://remix','千里之外 Remix'),song('a://bad','千里之外',['周杰伦'],{available:false}),song('a://mapping','千里之外',['周杰伦'],{provider_mappings:[{available:false}]}),song('a://ok',' 千 里之外！')];assert.equal(select(x,'千里之外').uri,'a://ok');assert.equal(select(x,'千里之外 Live').uri,'a://live');});
test('different singers use MA rank, explicit singer resolves, unknown singer fails',()=>{const x=[song('a://1'),song('b://1','千里之外',['其他歌手'])];assert.equal(select(x,'千里之外').uri,'a://1');assert.equal(select(x,'千里之外','其他歌手').uri,'b://1');assert.throws(()=>select(x,'千里之外','不存在'),/not_found/);});
test('non-exact unrelated results never chosen and missing metadata stays conservative',()=>{assert.throws(()=>select([song('a://1','发如雪')],'千里之外'),/not_found/);assert.throws(()=>select([song('a://1','千里之外',[]),song('b://1','千里之外',[])],'千里之外'),/ambiguous/);});
test('empty library but MA providers return songs reaches exact selected URI',async()=>{const calls=[];const rpc={close(){},async request(c,a){calls.push([c,a]);if(c==='music/search')return {tracks:a.providers?.includes('library')?[]:[song('ma-provider://track/1'),song('other://track/1')]};if(c==='players/get')return {available:true};if(c==='player_queues/get_active_queue')return {queue_id:'q'};}};
 const b=new MABackend(rpc,{accountId:'a',deviceId:'d',playerId:'p'});const m=new MAMusicService({getVoiceCommands:async()=>[]},b);m.setEnabled(true);
 for(const text of ['播放千里之外','播放周杰伦的千里之外'])assert.equal(await m.handleMessage({account_id:'a',device_id:'d',message:{response:{answer:[{question:text}]}}},{skipAIAnalysis:true}),true);
 assert.ok(calls.filter(([c])=>c==='music/search').every(([,a])=>a.library_only===false&&!a.providers));assert.deepEqual(calls.find(([c])=>c==='player_queues/play_media')[1].media,['ma-provider://track/1']);
});

test('generic titles follow MA order only after exact title/version/playability and artist filters',()=>{
 for(const title of ['合成甲','Synthetic Beta','雨后丙']) {
  const x=[song('p://wrong',`${title}续篇`,['甲']),song('p://live',title,['甲'],{version:'Live'}),song('p://off',title,['甲'],{available:false}),song('p://first',title,['乙']),song('q://same',title,['乙']),song('p://other',title,['甲'])];
  assert.equal(select(x,title).uri,'p://first');
  assert.equal(select(x,title,'甲').uri,'p://other');
  assert.equal(select(x,`${title} Live`).uri,'p://live');
  assert.throws(()=>select(x,title,'未知'),/ma_not_found/);
  assert.throws(()=>select(x,`${title} Remix`),/ma_not_found/);
 }
});
