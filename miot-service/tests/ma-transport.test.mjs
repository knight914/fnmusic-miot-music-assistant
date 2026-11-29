import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WebSocketServer} from 'ws';
import fs from 'node:fs/promises';
const temp=await fs.mkdtemp('/tmp/fnmusic-ma-ws-');
// Keep ws external and resolve it from the test package, not a public service.
await build({entryPoints:['src/ma/transport.ts'],outfile:`${temp}/transport.mjs`,bundle:true,platform:'node',format:'esm',external:['ws']});
// Import via a package-local generated bundle so Node resolves ws normally.
await fs.copyFile(`${temp}/transport.mjs`,'tests/.ma-transport-generated.mjs');
const {MATransport}=await import('./.ma-transport-generated.mjs');
await fs.unlink('tests/.ma-transport-generated.mjs');
test('public URL and embedded credentials rejected',()=>{
 for(const url of ['ws://example.com/ws','ws://8.8.8.8/ws','ws://user:pass@127.0.0.1/ws','ws://127.0.0.1/ws?token=x'])assert.throws(()=>new MATransport(url,'test-token'));
});
test('auth precedes query; partial results concatenate; stale blocked at send',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));
 const calls=[];server.on('connection',ws=>{ws.send(JSON.stringify({server_version:'2.10.8'}));ws.on('message',data=>{const msg=JSON.parse(data);calls.push(msg.command);if(msg.command==='auth')ws.send(JSON.stringify({message_id:msg.message_id,result:{authenticated:true}}));else {ws.send(JSON.stringify({message_id:msg.message_id,result:[1],partial:true}));ws.send(JSON.stringify({message_id:msg.message_id,result:[2],partial:false}));}});});
 const client=new MATransport(`ws://127.0.0.1:${server.address().port}/ws`,'test-token',500);
 try{assert.deepEqual(await client.request('player_queues/items'),[1,2]);await assert.rejects(client.request('player_queues/next',{},()=>false),/stale/);assert.deepEqual(calls,['auth','player_queues/items']);}finally{client.close();await new Promise(r=>server.close(r));}
});
test('write timeout never retransmits and closes without stop',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));let writes=0;
 server.on('connection',ws=>ws.on('message',data=>{const msg=JSON.parse(data);if(msg.command==='auth')ws.send(JSON.stringify({message_id:msg.message_id,result:{authenticated:true}}));else writes++;}));
 const client=new MATransport(`ws://127.0.0.1:${server.address().port}/ws`,'test-token',100);
 try{await assert.rejects(client.request('player_queues/next',{queue_id:'q'}),/ma_timeout_unknown/);assert.equal(writes,1);}finally{client.close();await new Promise(r=>server.close(r));}
});

test('MA string correlation IDs resolve auth and queries',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));
 server.on('connection',ws=>ws.on('message',data=>{const m=JSON.parse(data);ws.send(JSON.stringify({message_id:String(m.message_id),result:m.command==='auth'?true:['player']}));}));
 const client=new MATransport(`ws://127.0.0.1:${server.address().port}/ws`,'test-token',500);
 try{assert.deepEqual(await client.request('players/all'),['player']);assert.equal(client.pending.size,0);}finally{client.close();await new Promise(r=>server.close(r));}
});
test('MA InvalidToken23 string response rejects immediately, never timeout or query',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));const calls=[];
 server.on('connection',ws=>ws.on('message',data=>{const m=JSON.parse(data);calls.push(m.command);ws.send(JSON.stringify({message_id:String(m.message_id),error_code:23,details:'must-not-leak'}));}));
 const client=new MATransport(`ws://127.0.0.1:${server.address().port}/ws`,'test-token',1500);const start=Date.now();
 try{await assert.rejects(client.request('players/all'),/^Error: ma_auth_failed_23$/);assert.ok(Date.now()-start<1000);assert.deepEqual(calls,['auth']);assert.equal(client.pending.size,0);}finally{client.close();await new Promise(r=>server.close(r));}
});
