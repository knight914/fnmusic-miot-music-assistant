import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
const request=(port,path,token)=>new Promise((resolve,reject)=>{const req=http.get({host:'127.0.0.1',port,path,headers:token?{Authorization:`Bearer ${token}`}:{ }},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,body}));});req.on('error',reject)});
for (const enabled of [false,true]) test(`built host preserves legacy behavior (companion ${enabled?'enabled':'disabled'})`,async()=>{
 const data=await fs.mkdtemp('/tmp/fnmusic-ma-host-');
 await fs.writeFile(`${data}/storage.json`,JSON.stringify({config:JSON.stringify({conversation_monitor_enabled:false,voice_command_enabled:false}),accounts:'[]'}));
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const token='offline-host-test-token-0000000000000000';
 const companion='ab'.repeat(32);
 const child=spawn(process.execPath,['--import','./tests/ma-network-guard.mjs','host/ma.mjs'],{env:{...process.env,MUSIC_BACKEND:'ma',MIOT_HOST:'127.0.0.1',MIOT_PORT:String(port),MIOT_DATA_DIR:data,MIOT_TOKEN:token,MIOT_COMPANION_SECRET:enabled?companion:'',MA_ACCOUNT_ID:'fake-account',MA_DEVICE_ID:'fake-device',MA_PLAYER_ID:'fake-player',MA_WS_URL:'ws://127.0.0.1:1/ws',MA_TOKEN:'offline-token'}});
 let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 const done=new Promise(r=>child.once('exit',(code,signal)=>r({code,signal})));
 try{
  await Promise.race([new Promise((resolve,reject)=>{const interval=setInterval(()=>{if(output.includes('[ma-host] ready')){clearInterval(interval);resolve();}else if(child.exitCode!==null){clearInterval(interval);reject(Error(output));}},30);setTimeout(()=>{clearInterval(interval);reject(Error('startup_timeout '+output))},8000).unref();}),done.then(x=>{throw Error(JSON.stringify(x)+output)})]);
  assert.equal((await request(port,'/ma/info')).status,401);
  const info=await request(port,'/ma/info',token);assert.equal(info.status,200);assert.equal(JSON.parse(info.body).backend,'ma');
  for(const path of ['/player/play','/mina/play','/dlna/config','/config','/groups','/status/ws'])assert.equal((await request(port,path,token)).status,409);
  assert.equal((await request(port,'/ma/info',companion)).status,401);
  const status=await request(port,'/companion/v1/status',companion);
  assert.equal(status.status,enabled?200:401);
  if(enabled)assert.deepEqual(JSON.parse(status.body),{version:1,target_status_available:false});
  assert.equal(output.includes(companion),false);
  assert.equal(output.includes('offline-token'),false);assert.equal(output.includes(token),false);
 }finally{child.kill('SIGTERM');const result=await done;assert.equal(result.code,0,output);await fs.rm(data,{recursive:true,force:true});}
});
