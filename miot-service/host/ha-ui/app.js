'use strict';
const $=id=>document.getElementById(id);let account='';
async function call(path,body){
 const session=await fetch('api/session?secure='+(location.protocol==='https:'?'1':'0'),{cache:'no-store'}).then(r=>r.json());
 const r=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(body)});
 const j=await r.json();if(!r.ok||j.error)throw Error('操作失败或登录已失效；未重试，请重新核对。');return j;
}
function action(id,fn){$(id).onclick=async()=>{document.querySelectorAll('button').forEach(b=>b.disabled=true);try{$('notice').textContent='';await fn();if(!$('notice').textContent)$('notice').textContent='操作完成';await refresh();}catch(e){$('notice').textContent=e.message;}finally{document.querySelectorAll('button').forEach(b=>b.disabled=false);}};}
async function refresh(){const r=await fetch('api/status',{cache:'no-store'});if(r.ok)$('status').textContent=JSON.stringify(await r.json(),null,2);}
function options(id,list,label){$(id).replaceChildren();for(const item of list){const o=document.createElement('option');o.value=JSON.stringify(item);o.textContent=label(item);$(id).append(o);}}
action('save',async()=>{const token=$('token').value;$('token').value='';await call('ma',{url:$('url').value,token});});
action('players',async()=>{const j=await call('players',{});options('player',j.players,p=>p.name||p.player_id);});
action('qr',async()=>{clearQR();const j=await call('qrcode',{});account=j.account_id;for(const [id,key]of [['qrcode','qrcode_url'],['login','login_url']]){const u=new URL(j[key]);if(u.protocol!=='https:')throw Error('不安全的扫码链接');$(id)[id==='qrcode'?'src':'href']=u.href;$(id).hidden=false;}});
function clearQR(){account='';$('qrcode').removeAttribute('src');$('login').removeAttribute('href');$('qrcode').hidden=true;$('login').hidden=true;}
action('logout',async()=>{clearQR();$('token').value='';$('listen').checked=false;options('device',[],()=> '');options('player',[],()=> '');await call('logout',{});});
action('poll',async()=>{try{const j=await call('poll',{account_id:account});if(['success','expired','error'].includes(j.state))clearQR();$('notice').textContent=j.state||'扫码状态已更新';}catch(e){clearQR();throw e;}});
action('devices',async()=>{const j=await call('devices',{});options('device',j.devices,d=>(d.name||d.device_id)+' · '+d.account_id);});
action('mapping',async()=>{const d=JSON.parse($('device').value),p=JSON.parse($('player').value);await call('mapping',{account_id:d.account_id,device_id:d.device_id,player_id:p.player_id});});
action('apply',()=>call('listen',{enabled:$('listen').checked}));
action('stop',async()=>{$('listen').checked=false;await call('listen',{enabled:false});});
fetch('api/session?secure='+(location.protocol==='https:'?'1':'0'),{cache:'no-store'}).then(refresh).catch(()=>{$('notice').textContent='请从 HA Ingress 重新打开';});
