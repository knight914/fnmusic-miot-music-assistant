import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createController} from '../host/ha-controller.mjs';
async function fixture(fn){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ha-password-'));let running=false,clock=0,result={success:true,state:'success'},calls=[];
 const worker={running:()=>running,stop:async()=>{running=false;},start:async s=>{assert.equal(s.enabled,false);assert(!running);running=true;},clear:async()=>{},call:async(route,body)=>{calls.push({route,body});return result;}};
 const c=createController({dataDir:dir,worker,ma:async()=>[],now:()=>clock});
 try{await c.init();await fn({c,dir,calls,set:r=>result=r,tick:()=>clock+=180001});}finally{await c.close();fs.rmSync(dir,{recursive:true,force:true});}
}
const credentials={username:'synthetic',password:'SYNTHETIC_PASSWORD'};
for(const state of ['success','failed','need_verify'])test('password '+state+' is redacted and never enables listening',()=>fixture(async({c,dir,set,calls})=>{
 set({success:true,state,message:'SECRET',notification_url:'https://account.xiaomi.com/?secret=SECRET',tokenInfo:'SECRET'});
 assert.deepEqual(await c.action('/api/password',credentials),{state});assert.equal(c.status().listening,false);
 assert.equal(c.status().worker,state==='success');assert.equal(calls.length,1);assert.equal(calls[0].route,'/auth/login');
 assert(!fs.readFileSync(path.join(dir,'setup.json'),'utf8').includes(credentials.password));assert(!JSON.stringify(c.status()).includes('SECRET'));
}));
test('captcha continues same worker and hides account plus upstream fields',()=>fixture(async({c,set,calls})=>{
 set({success:true,state:'need_captcha',captcha_url:'aGVsbG8=',pass_token:'SECRET'});
 assert.deepEqual(await c.action('/api/password',credentials),{state:'need_captcha',captcha_image:'data:image/jpeg;base64,aGVsbG8='});
 set({success:true,state:'success',password:'SECRET'});assert.deepEqual(await c.action('/api/captcha',{captcha:'ABCD'}),{state:'success'});
 assert.equal(calls[1].route,'/auth/captcha');assert.deepEqual(calls[1].body,{account_id:'synthetic',captcha:'ABCD'});
 await assert.rejects(c.action('/api/captcha',{captcha:'ABCD'}));
}));
for(const image of ['', 'https://evil.invalid/?secret=TOKEN', '<svg/>'])test('unsafe captcha rejected '+image,()=>fixture(async({c,set})=>{
 set({success:true,state:'need_captcha',captcha_url:image});assert.deepEqual(await c.action('/api/password',credentials),{state:'captcha_unavailable'});assert.equal(c.status().worker,false);
}));
test('captcha expiry prevents any upstream request',()=>fixture(async({c,set,tick,calls})=>{
 set({success:true,state:'need_captcha',captcha_url:'AAAA'});await c.action('/api/password',credentials);tick();const n=calls.length;
 await assert.rejects(c.action('/api/captcha',{captcha:'1234'}));assert.equal(calls.length,n);assert.equal(c.status().worker,false);
}));
test('configuration change invalidates captcha',()=>fixture(async({c,set,calls})=>{
 set({success:true,state:'need_captcha',captcha_url:'AAAA'});await c.action('/api/password',credentials);await c.action('/api/listen',{enabled:false});const n=calls.length;
 await assert.rejects(c.action('/api/captcha',{captcha:'1234'}));assert.equal(calls.length,n);
}));
test('invalid credentials and unknown upstream state fail closed',()=>fixture(async({c,set,calls})=>{
 for(const body of [{},{username:'x',password:7},{username:' ',password:'x'}])await assert.rejects(c.action('/api/password',body));assert.equal(calls.length,0);
 set({success:true,state:'unexpected',password:'SECRET'});await assert.rejects(c.action('/api/password',credentials));assert.equal(c.status().worker,false);
}));
