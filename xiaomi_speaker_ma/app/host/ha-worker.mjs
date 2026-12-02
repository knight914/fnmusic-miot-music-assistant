import {fork} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {atomicPrivate} from './ha-controller.mjs';
export function createWorker(dataDir,{forkChild=fork,timeoutMs=15000}={}){
 let child,exited,ready=false;const secret=randomBytes(32).toString('hex');
 return {
  running:()=>ready&&!!child,
  async clear(){if(child)throw Error('worker_must_be_stopped');fs.rmSync(path.join(dataDir,'bridge'),{recursive:true,force:true});},
  async stop(){if(!child)return;const c=child;c.kill('SIGTERM');const timer=setTimeout(()=>c.kill('SIGKILL'),5000);await exited;clearTimeout(timer);child=undefined;ready=false;},
  async start(settings){
   if(child)throw Error('worker_already_running');
   const dir=path.join(dataDir,'bridge');fs.mkdirSync(dir,{recursive:true,mode:0o700});
   const file=path.join(dir,'storage.json');let storage={};try{storage=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw Error('storage_unreadable');}
   let cfg={};if(storage.config)cfg=JSON.parse(storage.config);
   storage.config=JSON.stringify({...cfg,conversation_monitor_enabled:settings.enabled===true,voice_command_enabled:settings.enabled===true});atomicPrivate(file,storage);
   const m=settings.mapping||{};
   if(storage.accounts){
    const accounts=JSON.parse(storage.accounts);
    if(!Array.isArray(accounts))throw Error('accounts_storage_invalid');
    for(const a of accounts)for(const d of a.devices||[])d.managed=settings.enabled===true&&a.id===m.account_id&&d.device_id===m.device_id;
    storage.accounts=JSON.stringify(accounts);atomicPrivate(file,storage);
   }
   // Do not inherit unrelated credentials from host environment.
   const env={PATH:process.env.PATH,NODE_ENV:'production',HA_ADDON:'1',MUSIC_BACKEND:'ma',MIOT_HOST:'127.0.0.1',MIOT_PORT:'8776',MIOT_TOKEN:secret,MIOT_DATA_DIR:dir,MA_WS_URL:settings.url,MA_TOKEN:settings.token,MA_ACCOUNT_ID:m.account_id||'',MA_DEVICE_ID:m.device_id||'',MA_PLAYER_ID:m.player_id||'',MA_TAKEOVER_MODE:'none'};
   child=forkChild(fileURLToPath(new URL('./ha-worker-child.mjs',import.meta.url)),[],{env,stdio:['ignore','ignore','ignore','ipc']});
   const c=child;exited=new Promise(resolve=>c.once('exit',()=>{ready=false;resolve();}));
   try{await new Promise((resolve,reject)=>{let settled=false;
    const fail=code=>{if(settled)return;settled=true;clearTimeout(timer);reject(Error(code));};
    const timer=setTimeout(()=>fail('worker_timeout'),timeoutMs);
    c.on('message',msg=>{if(!settled&&msg==='ready'){settled=true;clearTimeout(timer);ready=true;resolve();}});
    c.once('error',()=>fail('worker_failed'));c.once('exit',()=>fail('worker_exited'));
   });}catch(e){ready=false;c.kill('SIGKILL');await exited;child=undefined;throw e;}
  },
  async call(route,body){
   if(!ready)throw Error('worker_not_ready');
   const response=await fetch('http://127.0.0.1:8776'+route,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('worker_request_failed');return response.json();
  }
 };
}
