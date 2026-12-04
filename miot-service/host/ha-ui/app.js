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
action('qr',async()=>{clearPassword();clearQR();const j=await call('qrcode',{});account=j.account_id;for(const [id,key]of [['qrcode','qrcode_url'],['login','login_url']]){const u=new URL(j[key]);if(u.protocol!=='https:')throw Error('不安全的扫码链接');$(id)[id==='qrcode'?'src':'href']=u.href;$(id).hidden=false;}});
function clearQR(){account='';$('qrcode').removeAttribute('src');$('login').removeAttribute('href');$('qrcode').hidden=true;$('login').hidden=true;}
action('logout',async()=>{clearPassword();clearQR();$('token').value='';$('listen').checked=false;options('device',[],()=> '');options('player',[],()=> '');await call('logout',{});});
action('poll',async()=>{try{const j=await call('poll',{account_id:account});if(['success','expired','error'].includes(j.state))clearQR();$('notice').textContent=j.state||'扫码状态已更新';}catch(e){clearQR();throw e;}});
action('devices',async()=>{const j=await call('devices',{});options('device',j.devices,d=>(d.name||d.device_id)+' · '+d.account_id);});
action('mapping',async()=>{const d=JSON.parse($('device').value),p=JSON.parse($('player').value);await call('mapping',{account_id:d.account_id,device_id:d.device_id,player_id:p.player_id});});
action('apply',()=>call('listen',{enabled:$('listen').checked}));
action('stop',async()=>{$('listen').checked=false;await call('listen',{enabled:false});});
fetch('api/session?secure='+(location.protocol==='https:'?'1':'0'),{cache:'no-store'}).then(refresh).catch(()=>{$('notice').textContent='请从 HA Ingress 重新打开';});

function clearPassword(){ $('password').value='';$('captcha-code').value='';$('captcha-panel').hidden=true;$('captcha-image').removeAttribute('src'); }
function passwordResult(j){
 clearPassword();
 const messages={success:'小米登录成功；监听保持关闭，请读取设备并核对映射。',need_captcha:'请输入图形验证码，3 分钟后会话过期。',need_verify:'小米要求短信、邮箱或风险验证；本界面不支持完成此类验证，未登录成功。请改用原生扫码并在小米官方页面完成验证。',captcha_unavailable:'无法安全显示验证码；请重新登录或改用扫码。',failed:'账号密码登录未成功；请核对后手动重试或改用扫码。'};
 $('notice').textContent=messages[j.state]||'登录未成功';
 if(j.state==='need_captcha'){ $('captcha-image').src=j.captcha_image;$('captcha-panel').hidden=false; }
}
action('password-login',async()=>{
 if(location.protocol!=='https:'){clearPassword();throw Error('密码登录仅允许通过 HTTPS HA 页面操作；HTTP 请使用扫码。');}
 const username=$('username').value,password=$('password').value;clearPassword();clearQR();
 try{passwordResult(await call('password',{username,password}));}finally{$('password').value='';}
});
action('captcha-submit',async()=>{const captcha=$('captcha-code').value;clearPassword();passwordResult(await call('captcha',{captcha}));});
