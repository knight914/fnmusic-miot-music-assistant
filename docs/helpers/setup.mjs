import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
const [action, root, ...args] = process.argv.slice(2);
if (!root || !path.isAbsolute(root)) throw Error('absolute_private_root_required');
const admin = path.join(root, 'admin'), file = path.join(root, 'data/storage.json');
const read = name => fs.readFileSync(path.join(admin, name), 'utf8').trim();
const envPath = path.join(root, 'ma.env');
function env() { return Object.fromEntries(fs.readFileSync(envPath, 'utf8').trim().split('\n').map(line => {const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];})); }
function saveEnv(e) { fs.writeFileSync(envPath, Object.entries(e).map(([k,v]) => `${k}=${v}`).join('\n')+'\n', {mode:0o600}); }
function validURL(url) { const u=new URL(url); if(!['ws:','wss:'].includes(u.protocol)||u.username||u.password||u.search||!(u.hostname==='localhost'||/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(u.hostname))) throw Error('private_MA_WS_URL_required'); }
function load() {const data=JSON.parse(fs.readFileSync(file,'utf8')); const cfg=JSON.parse(data.config||'{}'), accounts=JSON.parse(data.accounts||'[]'); if(!Array.isArray(accounts)||!cfg||typeof cfg!=='object'||Array.isArray(cfg))throw Error('unexpected_schema'); return {data,cfg,accounts};}
function save({data,cfg,accounts}) { data.config=JSON.stringify(cfg);data.accounts=JSON.stringify(accounts);const backup=file+'.backup-'+Date.now();fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);fs.chmodSync(backup,0o600);fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(file+'.tmp',file); }
if(action==='init') {
 const [url]=args; validURL(url);
 if(fs.existsSync(envPath))throw Error('already_initialized');
 fs.mkdirSync(admin,{recursive:true,mode:0o700});fs.mkdirSync(path.join(root,'data'),{recursive:true,mode:0o700});
 const token=randomBytes(32).toString('hex');fs.writeFileSync(path.join(admin,'host-token'),token,{mode:0o600,flag:'wx'});
 saveEnv({MUSIC_BACKEND:'ma',MIOT_HOST:'127.0.0.1',MIOT_PORT:'8776',MIOT_DATA_DIR:'/data/ma',MIOT_TOKEN:token,MA_WS_URL:url,MA_TOKEN_FILE:'/data/admin/ma-token',MA_TOKEN:'setup-only-not-a-valid-jwt',MA_ACCOUNT_ID:'SETUP_DISABLED',MA_DEVICE_ID:'SETUP_DISABLED',MA_PLAYER_ID:'SETUP_DISABLED',MA_TAKEOVER_MODE:'none'});
 console.log('Created private environment and independent host token. Listening remains disabled.');
} else if(action==='api') {
 const route=args[0]; if(!['/ma/info','/ma/status','/auth/status','/conversation/status','/accounts'].includes(route))throw Error('read_only_route_required');
 const r=await fetch('http://127.0.0.1:8776'+route,{headers:{authorization:'Bearer '+read('host-token')}});const j=await r.json();
 console.log('HTTP',r.status);
 if(route==='/accounts') console.log(JSON.stringify((j.data||[]).map(a=>({account_id:a.id,devices:(a.devices||[]).map(d=>({device_id:d.device_id,name:d.device_name,managed:d.managed}))})),null,2));
 else console.log(JSON.stringify(j,null,2));
 if(!r.ok)process.exitCode=1;
} else if(action==='players') {
 const e=env();validURL(e.MA_WS_URL); const require=createRequire(new URL('../../miot-service/package.json',import.meta.url));const WebSocket=require('ws');
 const ws=new WebSocket(e.MA_WS_URL);let seq=0;const pending=new Map();
 ws.on('message',raw=>{let j;try{j=JSON.parse(raw.toString());}catch{return;}const p=pending.get(String(j.message_id));if(!p)return;if(j.error_code!==undefined){pending.delete(String(j.message_id));p.reject(Error('ma_rpc_error_'+j.error_code));}else if(j.partial){if(Array.isArray(j.result))p.parts.push(...j.result);}else{pending.delete(String(j.message_id));p.resolve(p.parts.length?[...p.parts,...(Array.isArray(j.result)?j.result:[])]:j.result);}});
 const timer=setTimeout(()=>{console.error('MA timeout');ws.terminate();process.exitCode=1;},15000);
 const rpc=(command,args={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(String(id),{resolve,reject,parts:[]});ws.send(JSON.stringify({message_id:id,command,args}));});
 try {await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.on('error',()=>reject(Error('ma_connection_failed')));});await rpc('auth',{token:read('ma-token')});const players=await rpc('players/all');if(!Array.isArray(players))throw Error('unexpected_players_result');console.log(JSON.stringify(players.map(p=>({player_id:p.player_id,name:p.name,available:p.available,synced_to:p.synced_to,group_members:p.group_members})),null,2));}catch(e){console.error(e.message);process.exitCode=1;}finally{clearTimeout(timer);ws.close();}
} else if(['map','enable','disable','inspect'].includes(action)) {
 if(action!=='inspect'&&args[0]!=='STOPPED')throw Error('stop_container_then_pass_STOPPED');
 const s=load();
 if(action==='inspect')console.log(JSON.stringify({monitor:s.cfg.conversation_monitor_enabled===true,voice:s.cfg.voice_command_enabled===true,accounts:s.accounts.map(a=>({account_id:a.id,devices:(a.devices||[]).map(d=>({device_id:d.device_id,name:d.device_name,managed:d.managed}))}))},null,2));
 else if(action==='map') {
 const [,account,device,player]=args;
 if(![account,device,player].every(v=>typeof v==='string'&&v.length&&!/[\r\n=]/.test(v)))throw Error('three_valid_IDs_required');
 if(!s.accounts.some(a=>a.id===account&&(a.devices||[]).some(d=>d.device_id===device)))throw Error('target_not_in_stored_accounts');
 if(!read('ma-token'))throw Error('MA_token_required');
 s.cfg.conversation_monitor_enabled=false;s.cfg.voice_command_enabled=false;s.cfg.debug_log_enabled=false;
 for(const a of s.accounts)for(const d of a.devices||[])d.managed=a.id===account&&d.device_id===device;
 const e=env();Object.assign(e,{MA_ACCOUNT_ID:account,MA_DEVICE_ID:device,MA_PLAYER_ID:player});delete e.MA_TOKEN;save(s);saveEnv(e);console.log('One device mapped; both switches OFF. Recreate container.');
 } else {
 const enable=action==='enable';
 if(enable){const e=env();const selected=s.accounts.flatMap(a=>(a.devices||[]).filter(d=>d.managed===true).map(d=>[a.id,d.device_id]));if(selected.length!==1||selected[0][0]!==e.MA_ACCOUNT_ID||selected[0][1]!==e.MA_DEVICE_ID||!e.MA_PLAYER_ID||e.MA_PLAYER_ID==='SETUP_DISABLED')throw Error('exact_single_mapping_required');if(!read('ma-token'))throw Error('MA_token_required');}
 s.cfg.conversation_monitor_enabled=enable;s.cfg.voice_command_enabled=enable;s.cfg.debug_log_enabled=false;save(s);console.log(enable?'Both switches ON; single stored mapping checked.':'Both switches OFF.');
 }
} else throw Error('action_required: init/api/players/inspect/map/enable/disable');
