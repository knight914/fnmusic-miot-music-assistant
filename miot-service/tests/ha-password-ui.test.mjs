import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('UI HTTPS password input clears on success/failure, risk is explicit, QR retained',async()=>{
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{value:'',hidden:false,textContent:'',removeAttribute(){},replaceChildren(){},append(){}});return elements.get(id);};
 let result={state:'need_verify'},fail=false,requests=[];
 const ctx={document:{getElementById:get,querySelectorAll:()=>[],createElement:()=>({})},location:{protocol:'https:'},URL,fetch:async(url,opts)=>{
  if(url.startsWith('api/session'))return {json:async()=>({csrf:'SYNTHETIC'})};
  if(url==='api/status')return {ok:true,json:async()=>({})};
  requests.push({url,body:JSON.parse(opts.body)});if(fail)throw Error('synthetic failure');return {ok:true,json:async()=>result};
 }};
 vm.runInNewContext(fs.readFileSync(new URL('../host/ha-ui/app.js',import.meta.url),'utf8'),ctx);
 get('username').value='synthetic';get('password').value='FAKE_ONLY';await get('password-login').onclick();assert.equal(get('password').value,'');assert.match(get('notice').textContent,/未登录成功/);assert.equal(requests[0].url,'api/password');
 fail=true;get('password').value='FAKE_ONLY';await get('password-login').onclick();assert.equal(get('password').value,'');
 ctx.location.protocol='http:';const n=requests.length;get('password').value='FAKE_ONLY';await get('password-login').onclick();assert.equal(requests.length,n);assert.equal(get('password').value,'');assert.match(get('notice').textContent,/HTTPS/);
 assert.equal(typeof get('qr').onclick,'function');assert.equal(typeof get('poll').onclick,'function');
});
