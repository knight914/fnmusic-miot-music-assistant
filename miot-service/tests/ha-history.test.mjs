import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';
import {createController} from '../host/ha-controller.mjs';
test('Addon enable/restart lifecycle with real monitor never delivers previous conversation history',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ha-history-'));
 await build({entryPoints:['src/conversation/monitor.ts'],outfile:path.join(dir,'monitor.mjs'),bundle:true,platform:'node',format:'esm'});
 const {ConversationMonitor}=await import(path.join(dir,'monitor.mjs'));globalThis.songloft={log:{info(){},warn(){},error(){}}};
 const delivered=[];const T=Date.now()-1000;const ask=timestamp_ms=>({timestamp_ms,response:{answer:[{question:'播放合成测试'}]}});let batch=[],running=false,monitor,device;
 const worker={running:()=>running,stop:async()=>{running=false;monitor?.stop();},start:async settings=>{
  running=true;monitor=new ConversationMonitor({getAccounts:async()=>[{id:'a'}],getManagedDevices:async()=>[{device_id:'d',device_name:'synthetic',hardware:'LX06'}],getMinaClient:()=>({getLatestAskFromXiaoai:async()=>batch})},{getWebhooks:async()=>[]});
  monitor.registerCallback('test',m=>delivered.push(m));
  if(settings.enabled){monitor.enabled=true;monitor.generation=1;await monitor.refreshDevices(1);device=monitor.devices.get('a:d');device.startedAtMs=T;}
 },call:async()=>({devices:[{account_id:'a',device_id:'d'}]})};
 const make=()=>createController({dataDir:dir,worker,ma:async()=>[{player_id:'p'}]});let c=make();
 try{
  await c.init();await c.action('/api/ma',{url:'ws://127.0.0.1/ws',token:'synthetic'});await c.action('/api/mapping',{account_id:'a',device_id:'d',player_id:'p'});await c.action('/api/listen',{enabled:true});assert.equal(c.status().listening,true);
  await monitor.pollDevice(device,1);batch=[ask(T-10),ask(T)];await monitor.pollDevice(device,1);assert.equal(delivered.length,0);
  batch=[ask(T+1)];await monitor.pollDevice(device,1);assert.equal(delivered.length,1);
  await c.close();c=make();await c.init();assert.equal(c.status().listening,false);assert.equal(monitor.enabled,false);
  await c.action('/api/listen',{enabled:true});await monitor.pollDevice(device,1);assert.equal(delivered.length,1,'new process primes even previously delivered record');
  batch=[ask(T+2)];await monitor.pollDevice(device,1);assert.equal(delivered.length,2);
 }finally{await c.close();fs.rmSync(dir,{recursive:true,force:true});}
});
