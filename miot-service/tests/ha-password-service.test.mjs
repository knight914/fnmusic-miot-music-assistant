import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import '../host/crypto.mjs';
test('actual AuthService direct/captcha success never persists password; MinaAuth holds hash only',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'ha-service-'));
 try{
 const outfile=path.join(dir,'auth.mjs');await build({stdin:{contents:"export {AuthService} from './src/auth/service.ts'; export {MinaAuth} from './src/mina/auth.ts';",resolveDir:root},outfile,bundle:true,platform:'node',format:'esm',external:['@songloft/plugin-sdk'],nodePaths:[path.join(root,'node_modules')]});
 // Place output next to dependencies for the external SDK import.
 const local=path.join(root,'node_modules','.ha-password-test-'+process.pid+'.mjs');fs.copyFileSync(outfile,local);
 try{const {AuthService,MinaAuth}=await import(pathToFileURL(local));
 const auth=new MinaAuth();auth.loginService=async()=>({state:'failed'});await auth.login('synthetic','FAKE_ONLY');assert.notEqual(auth.password,'FAKE_ONLY');assert.equal(auth.password.length,32);
 const tokenInfo={user_id:'synthetic',services:{},created_at:new Date().toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()};let challenge=false;
 MinaAuth.prototype.login=async()=>challenge?{state:'need_captcha',captchaImage:'AAAA'}:{state:'success',tokenInfo};
 MinaAuth.prototype.loginWithCaptcha=async()=>({state:'success',tokenInfo});
 const writes=[];const cfg={getAccount:async()=>({id:'synthetic'}),updateAccount:async(id,u)=>writes.push(u)};
 const manager={setMinaClient:()=>{},setAccountLoggedIn:async()=>{}};
 const service=new AuthService(cfg,manager);service.startTokenRefresh=()=>{};
 assert.equal((await service.login('synthetic','synthetic','FAKE_ONLY')).state,'success');
 challenge=true;assert.equal((await service.login('synthetic','synthetic','FAKE_ONLY')).state,'need_captcha');assert.equal((await service.submitCaptcha('synthetic','ABCD')).state,'success');
 assert(!JSON.stringify(writes).includes('FAKE_ONLY'));assert.equal(writes.filter(u=>u.password==='').length,2);
 }finally{fs.rmSync(local,{force:true});}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
