import fs from 'node:fs';
import path from 'node:path';
export function atomicPrivate(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});fs.chmodSync(path.dirname(file),0o700);
 const tmp=file+'.tmp';let fd;
 try{fd=fs.openSync(tmp,'w',0o600);fs.fchmodSync(fd,0o600);fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);const dir=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}}
 finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
export function createController({dataDir,worker,ma,write=atomicPrivate,now=Date.now}){
 const file=path.join(dataDir,'setup.json');const empty=()=>({url:'',token:'',mapping:null,enabled:false});let settings=empty();
 try{settings={...settings,...JSON.parse(fs.readFileSync(file,'utf8')),enabled:false};}catch(e){if(e.code!=='ENOENT')throw Error('setup_config_unreadable');}
 let tail=Promise.resolve(),players=[],devices=[],qr=null;
 const serial=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
 const persist=()=>write(file,settings);
 async function stop(){settings.enabled=false;qr=null;await worker.stop();persist();}
 async function discover(){const j=await worker.call('/addon/devices',{});if(!Array.isArray(j.devices))throw Error('devices_unavailable');devices=j.devices;return devices;}
 return {
  async init(){await serial(async()=>{persist();await worker.start({...settings,enabled:false});});},
  status(){return {configured:!!settings.token,ma_url:settings.url,mapping:settings.mapping,listening:settings.enabled&&worker.running(),worker:worker.running(),qr_state:qr?(now()>=qr.expires?'expired':qr.state):'idle'};},
  action(route,body){return serial(async()=>{
   if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid_body');
   if(route==='/api/poll'){
    if(settings.enabled||!worker.running()||!qr||qr.account!==body.account_id||now()>=qr.expires){qr=null;throw Error('qr_session_expired');}
    const r=await worker.call('/auth/qrcode/poll',{account_id:qr.account});
    if(!r.success||!['waiting','scanned','success','expired','error'].includes(r.state))throw Error('xiaomi_auth_failed');
    if(qr.state==='scanned'&&r.state==='waiting')throw Error('qr_state_regressed');
    qr.state=r.state;
    if(['success','expired','error'].includes(r.state)){qr=null;if(r.state==='success'&&(typeof r.account_id!=='string'||!r.account_id))throw Error('invalid_account');}
    return {success:true,state:r.state,...(r.state==='success'?{account_id:r.account_id}:{})};
   }
   // Stop before every configuration or auth replacement, and invalidate old QR.
   // Logout must not first rewrite the old credentials (including disk-full cases).
   if(route==='/api/logout'){
    settings.enabled=false;qr=null;await worker.stop();
    // Clear in-memory credentials first. No new process if any disk cleanup fails.
    settings=empty();players=[];devices=[];
    await worker.clear();persist();return {success:true};
   }
   if(route==='/api/password'){
    await stop();
    if(typeof body.username!=='string'||!body.username.trim()||body.username.length>254||typeof body.password!=='string'||!body.password||body.password.length>1024)throw Error('invalid_credentials');
    await worker.start(settings);
    const r=await worker.call('/auth/login',{account_id:body.username.trim(),username:body.username.trim(),password:body.password});
    // Allowlist only: never relay upstream messages, tokens or verification URLs.
    if(!r.success||!['success','need_captcha','need_verify','failed'].includes(r.state))throw Error('xiaomi_auth_failed');
    if(r.state==='need_captcha'){
     qr={account:body.username.trim(),state:'need_captcha',expires:now()+180000};
     const image=r.captcha_url;
     if(typeof image!=='string'||image.length>524288||!/^[A-Za-z0-9+/=]+$/.test(image)){
      await stop();return {state:'captcha_unavailable'};
     }
     return {state:'need_captcha',captcha_image:'data:image/jpeg;base64,'+image};
    }
    if(r.state!=='success')await stop();
    return {state:r.state};
   }
   if(route==='/api/captcha'){
    if(settings.enabled||!worker.running()||!qr||qr.state!=='need_captcha'||now()>=qr.expires)throw Error('password_session_expired');
    if(typeof body.captcha!=='string'||!body.captcha.trim()||body.captcha.length>32)throw Error('invalid_captcha');
    const r=await worker.call('/auth/captcha',{account_id:qr.account,captcha:body.captcha.trim()});
    if(!r.success||!['success','need_captcha','need_verify','failed'].includes(r.state))throw Error('xiaomi_auth_failed');
    if(r.state==='need_captcha'){
     if(typeof r.captcha_url==='string'&&r.captcha_url.length<=524288&&/^[A-Za-z0-9+/=]+$/.test(r.captcha_url))return {state:'need_captcha',captcha_image:'data:image/jpeg;base64,'+r.captcha_url};
     await stop();return {state:'captcha_unavailable'};
    }
    qr=null;if(r.state!=='success')await stop();return {state:r.state};
   }
   await stop();
   if(route==='/api/ma'){
    await ma(body.url,body.token);settings={...settings,url:body.url,token:body.token,mapping:null};players=[];persist();
   }else if(route==='/api/players'){
    players=await ma(settings.url,settings.token);await worker.start(settings);return {players};
   }else if(route==='/api/mapping'){
    await worker.start(settings);await discover();players=await ma(settings.url,settings.token);
    if(!devices.some(d=>d.account_id===body.account_id&&d.device_id===body.device_id)||!players.some(p=>p.player_id===body.player_id))throw Error('invalid_mapping');
    await worker.stop();settings.mapping={account_id:body.account_id,device_id:body.device_id,player_id:body.player_id};persist();
   }else if(route==='/api/listen'){
    if(body.enabled===true){
     if(!settings.mapping||!settings.token)throw Error('mapping_required');
     await worker.start({...settings,enabled:false});await discover();players=await ma(settings.url,settings.token);
     const m=settings.mapping;if(!devices.some(d=>d.account_id===m.account_id&&d.device_id===m.device_id)||!players.some(p=>p.player_id===m.player_id))throw Error('mapping_expired');
     await worker.stop();settings.enabled=true;persist();
    }else if(body.enabled!==false)throw Error('invalid_listen');
   }else if(route==='/api/qrcode'||route==='/api/devices'){
    await worker.start(settings);
    if(route==='/api/devices')return {devices:await discover()};
    const r=await worker.call('/auth/qrcode',{});
    if(!r.success||typeof r.account_id!=='string'||!r.account_id)throw Error('xiaomi_auth_failed');
    for(const value of [r.qrcode_url,r.login_url]){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error('unsafe_qr_url');}
    qr={account:r.account_id,state:'waiting',expires:now()+180000};
    return {success:true,account_id:r.account_id,qrcode_url:r.qrcode_url,login_url:r.login_url};
   }else throw Error('unknown_action');
   await worker.start(settings);return {success:true};
  }).catch(async e=>{
   settings.enabled=false;qr=null;
   try{await worker.stop();}finally{try{persist();}catch{/* Never replace the original failure or restart after write failure. */}}
   throw e;
  });},
  close(){return serial(stop);}
 };
}
