import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const script=new URL('./setup.mjs',import.meta.url).pathname;
const call=(...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8'});
test('synthetic KV: init, reject duplicate/unknown mapping, exact single managed, toggle and preserve strings',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ma-docs-'));
 try {
 assert.equal(call('init',root,'ws://127.0.0.1:9999/ws').status,0);
 assert.notEqual(call('init',root,'ws://127.0.0.1:9999/ws').status,0);
 assert.equal(fs.statSync(root+'/ma.env').mode&0o777,0o600);
 assert.match(fs.readFileSync(root+'/ma.env','utf8'),/^MA_TAKEOVER_MODE=none$/m);
 fs.writeFileSync(root+'/admin/ma-token','synthetic-only-not-a-real-jwt');
 const file=root+'/data/storage.json';
 fs.writeFileSync(file,JSON.stringify({config:JSON.stringify({custom:'keep'}),accounts:JSON.stringify([{id:'synthetic-account',services:{},devices:[{device_id:'synthetic-a',device_name:'A',managed:true},{device_id:'synthetic-b',managed:true}]}]),unrelated:'keep'}));
 assert.notEqual(call('enable',root).status,0);
 assert.notEqual(call('map',root,'STOPPED','synthetic-account','absent','synthetic-player').status,0);
 assert.equal(call('map',root,'STOPPED','synthetic-account','synthetic-a','synthetic-player').status,0);
 assert.equal(call('enable',root,'STOPPED').status,0);
 let data=JSON.parse(fs.readFileSync(file));
 assert.equal(typeof data.accounts,'string');assert.equal(JSON.parse(data.accounts)[0].devices.filter(d=>d.managed).length,1);
 assert.equal(JSON.parse(data.config).voice_command_enabled,true);assert.equal(JSON.parse(data.config).custom,'keep');assert.equal(data.unrelated,'keep');
 assert.equal(call('disable',root,'STOPPED').status,0);
 assert.equal(JSON.parse(JSON.parse(fs.readFileSync(file)).config).voice_command_enabled,false);
 assert.ok(!fs.readFileSync(root+'/ma.env','utf8').includes('MA_TOKEN=setup'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('MA player listing mock: string IDs and partial responses, auth then read only',async()=>{
 const require=createRequire(new URL('../../miot-service/package.json',import.meta.url));const {WebSocketServer}=require('ws');
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ma-docs-ws-'));const commands=[];
 try {
 const url=`ws://127.0.0.1:${server.address().port}/ws`;assert.equal(call('init',root,url).status,0);fs.writeFileSync(root+'/admin/ma-token','synthetic-only');
 server.on('connection',ws=>ws.on('message',raw=>{const j=JSON.parse(raw);commands.push(j.command);if(j.command==='auth')ws.send(JSON.stringify({message_id:String(j.message_id),result:{}}));else {ws.send(JSON.stringify({message_id:String(j.message_id),partial:true,result:[{player_id:'synthetic-player',name:'mock',available:true}]}));ws.send(JSON.stringify({message_id:String(j.message_id),result:[]}));}}));
 const p=spawn(process.execPath,[script,'players',root]);let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);const code=await new Promise(r=>p.on('close',r));assert.equal(code,0,out);assert.match(out,/synthetic-player/);assert.deepEqual(commands,['auth','players/all']);
 }finally{for(const ws of server.clients)ws.terminate();await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
});
