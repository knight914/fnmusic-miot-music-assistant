import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createIngress,trustedIngress} from '../host/ha-ingress.mjs';
import {createController} from '../host/ha-controller.mjs';
import {createWorker} from '../host/ha-worker.mjs';
test('Ingress checks socket not forwarded headers, relative assets, CSRF and replay',async()=>{
 assert(trustedIngress('172.30.32.2'));assert(trustedIngress('::ffff:172.30.32.2'));assert(!trustedIngress('127.0.0.1'));
 let actions=0;const controller={status:()=>({configured:false}),action:async()=>{actions++;return {success:true};}};
 const denied=createIngress({controller});await new Promise(r=>denied.listen(0,'127.0.0.1',r));
 const d=await fetch(`http://127.0.0.1:${denied.address().port}/api/session`,{headers:{'x-forwarded-for':'172.30.32.2'}});assert.equal(d.status,403);await new Promise(r=>denied.close(r));
 const server=createIngress({controller,trusted:a=>a==='127.0.0.1'});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const url=`http://127.0.0.1:${server.address().port}`;
 const html=await fetch(url+'/').then(r=>r.text());assert(html.includes('src="app.js"'));assert(!html.includes('src="/'));
 const s=await fetch(url+'/api/session',{headers:{'x-ingress-path':'/api/hassio_ingress/abc_123'}});const cookie=s.headers.get('set-cookie');assert(cookie.includes('HttpOnly'));assert(cookie.includes('SameSite=Strict'));assert(cookie.includes('Path=/api/hassio_ingress/abc_123/'));
 const {csrf}=await s.json();const headers={'Content-Type':'application/json',cookie:cookie.split(';')[0]};
 assert.equal((await fetch(url+'/api/ma',{method:'POST',headers,body:'{}'})).status,403);
 headers['X-CSRF-Token']=csrf;
 assert.equal((await fetch(url+'/api/ma',{method:'POST',headers,body:'{}'})).status,200);
 assert.equal((await fetch(url+'/api/ma',{method:'POST',headers,body:'{}'})).status,401);assert.equal(actions,1);
 }finally{await new Promise(r=>server.close(r));}
});
test('empty setup, serialization, private files, failed login and real mapping checks',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ha-addon-test-'));let running=false,enabled=false;const order=[];
 const worker={running:()=>running,stop:async()=>{order.push('stop');running=false;},start:async s=>{assert(!running);order.push('start');running=true;enabled=s.enabled;},call:async route=>route==='/addon/devices'?{devices:[{account_id:'a',device_id:'d',name:'mock'}]}:{success:true,state:'success',account_id:'a'}};
 const ma=async(u,t)=>{order.push('validate');if(t==='bad')throw Error('login_expired');return [{player_id:'p',name:'mock'}];};
 const c=createController({dataDir:dir,worker,ma});
 try{await c.init();assert.equal(c.status().configured,false);assert.equal(enabled,false);
 await c.action('/api/ma',{url:'ws://127.0.0.1/ws',token:'synthetic'});assert(order.indexOf('stop')<order.indexOf('validate'));
 assert(!JSON.stringify(c.status()).includes('synthetic'));assert.equal(fs.statSync(path.join(dir,'setup.json')).mode&0o777,0o600);
 await assert.rejects(c.action('/api/mapping',{account_id:'a',device_id:'fake',player_id:'p'}));assert.equal(running,false);
 await c.action('/api/mapping',{account_id:'a',device_id:'d',player_id:'p'});assert.equal(enabled,false);
 await c.action('/api/listen',{enabled:true});assert.equal(enabled,true);
 await Promise.all([c.action('/api/listen',{enabled:false}),c.action('/api/players',{})]);assert.equal(enabled,false);
 await assert.rejects(c.action('/api/ma',{url:'ws://127.0.0.1/ws',token:'bad'}));assert.equal(c.status().listening,false);assert.equal(running,false);
 await c.close();
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('real child boots with empty data, no credentials and clean shutdown',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ha-empty-child-'));const w=createWorker(dir);
 try{await w.start({url:'',token:'',mapping:null,enabled:false});assert.equal(w.running(),true);const j=await w.call('/addon/devices',{});assert.deepEqual(j.devices,[]);assert.equal(fs.statSync(path.join(dir,'bridge/storage.json')).mode&0o777,0o600);await w.stop();assert.equal(w.running(),false);}finally{await w.stop();fs.rmSync(dir,{recursive:true,force:true});}
});
test('HTTP Ingress cookie works; HTTPS requests Secure; forwarded scheme never grants trust; same-origin frame CSP',async()=>{
 const server=createIngress({controller:{status:()=>({}),action:async()=>({success:true})},trusted:a=>a==='127.0.0.1'});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const url=`http://127.0.0.1:${server.address().port}`;
  const plain=await fetch(url+'/api/session?secure=0',{headers:{'x-forwarded-proto':'https','x-ingress-path':'/api/hassio_ingress/test'}});const cookie=plain.headers.get('set-cookie');assert(!cookie.includes('; Secure'));assert(!cookie.includes('Domain='));assert(cookie.includes('HttpOnly'));assert(cookie.includes('SameSite=Strict'));
  const {csrf}=await plain.json();assert.equal((await fetch(url+'/api/listen',{method:'POST',headers:{Cookie:cookie.split(';')[0],'Content-Type':'application/json','X-CSRF-Token':csrf},body:'{}'})).status,200);
  const tls=await fetch(url+'/api/session?secure=1');assert(tls.headers.get('set-cookie').includes('; Secure'));
  const html=await fetch(url+'/');assert(html.headers.get('content-security-policy').includes("frame-ancestors 'self'"));assert(!html.headers.has('x-frame-options'));
  const malicious=await fetch(url+'/api/session',{headers:{'x-ingress-path':'/; Domain=example.com'}});assert(malicious.headers.get('set-cookie').includes('Path=/'));assert(!malicious.headers.get('set-cookie').includes('Domain='));
 }finally{await new Promise(r=>server.close(r));}
});
