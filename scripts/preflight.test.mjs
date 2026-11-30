import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {spawn} from 'node:child_process';
const script=new URL('./preflight.sh',import.meta.url).pathname;
const run=(args=[])=>new Promise(resolve=>{
 const p=spawn('sh',[script,...args],{env:{...process.env,MA_TOKEN:'PREFLIGHT_SECRET_MUST_NOT_PRINT',MIOT_TOKEN:'PREFLIGHT_SECRET_MUST_NOT_PRINT'}});
 let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('close',code=>resolve({code,out}));
});
test('preflight never prints injected secret and identifies human MA prerequisites',async()=>{
 const {out}=await run();assert.ok(!out.includes('PREFLIGHT_SECRET_MUST_NOT_PRINT'));assert.match(out,/manual playback/);assert.match(out,/NOT deployment completion/);
});
test('preflight rejects arguments without interpreting them',async()=>{
 const {code,out}=await run(['not-an-env-file']);assert.equal(code,2);assert.match(out,/no secrets or arguments accepted/);
});
test('preflight detects documented loopback port conflict without stopping it',async()=>{
 const server=net.createServer();await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(19778,'127.0.0.1',resolve);});
 try {const {code,out}=await run();assert.notEqual(code,0);assert.match(out,/FAIL loopback port 19778 unavailable/);assert.equal(server.listening,true);}
 finally {await new Promise(resolve=>server.close(resolve));}
});
