import test from 'node:test';
import assert from 'node:assert/strict';
import {WebSocketServer} from 'ws';
import {readMAPlayers} from '../host/ha-ma.mjs';
const jwt=claims=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.synthetic';
test('MA auth then players only; partial lists; expired/system/invalid rejection',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));const calls=[];
 server.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);calls.push(m.command);if(m.command==='auth'){ws.send(JSON.stringify({message_id:'1',result:{authenticated:true,user:{user_id:'ordinary',role:'user',enabled:true}}}));}else{ws.send(JSON.stringify({message_id:'2',partial:true,result:[{player_id:'single',name:'Standalone'}]}));ws.send(JSON.stringify({message_id:'2',result:[{player_id:'group',group_members:['a','b']},{player_id:'synced',synced_to:'single'}]}));}}));
 try{const url=`ws://127.0.0.1:${server.address().port}/ws`;assert.deepEqual(await readMAPlayers(url,jwt({exp:Math.floor(Date.now()/1000)+3600})),[{player_id:'single',name:'Standalone'}]);assert.deepEqual(calls,['auth','players/all']);await assert.rejects(readMAPlayers(url,jwt({exp:1})));await assert.rejects(readMAPlayers(url,jwt({is_system:true})));await assert.rejects(readMAPlayers('ws://example.com/ws',jwt({})));}finally{await new Promise(r=>server.close(r));}
});
test('MA auth failure never queries players or retries',async()=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));const calls=[];server.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);calls.push(m.command);ws.send(JSON.stringify({message_id:m.message_id,error_code:23}));}));
 try{await assert.rejects(readMAPlayers(`ws://127.0.0.1:${server.address().port}/ws`,jwt({})));assert.deepEqual(calls,['auth']);}finally{await new Promise(r=>server.close(r));}
});
for(const [name,user] of Object.entries({service:{user_id:'svc',role:'service',enabled:true},guest:{user_id:'g',role:'guest',enabled:true},disabled:{user_id:'u',role:'user',enabled:false},missing:null,unknown:{user_id:'u',role:'custom-admin',enabled:true},incomplete:{role:'user',enabled:true}})){
 test('server identity rejects '+name+' despite ordinary JWT claims',async()=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(r=>server.once('listening',r));const calls=[];
  server.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);calls.push(m.command);ws.send(JSON.stringify({message_id:m.message_id,result:{authenticated:true,user}}));}));
  try{await assert.rejects(readMAPlayers(`ws://127.0.0.1:${server.address().port}/ws`,jwt({role:'user',is_system:false})));assert.deepEqual(calls,['auth']);}finally{await new Promise(r=>server.close(r));}
 });
}
