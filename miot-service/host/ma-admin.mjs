// Isolated setup only: HTTPS loopback, existing independent bearer token as Basic password.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import {timingSafeEqual} from 'node:crypto';
const root=process.env.ADMIN_ROOT||'/data/admin';
const token=fs.readFileSync(root+'/host-token','utf8').trim();
const equal=(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const allowed=new Set(['/auth/qrcode','/auth/qrcode/poll','/auth/status']);
const html=`<!doctype html><meta charset="utf-8"><title>独立 MA 认证</title><h1>独立 MA 认证（监控/播放保持关闭）</h1><p>1. 在 MA 用户菜单中创建专用长期令牌，再粘贴到此处。令牌只发送到本独立服务。</p><input id="token" type="password" autocomplete="off" placeholder="MA 专用长期令牌"><button id="save">保存并只读验证</button><p>2. 小米原项目扫码登录：</p><button id="qr">获取二维码</button><p><a id="link" target="_blank" rel="noreferrer">小米登录链接</a></p><img id="image" style="max-width:300px"><button id="poll">检查扫码结果</button><button id="status">认证状态</button><pre id="out"></pre><script>
let account='';const out=document.getElementById('out');async function call(path,data){const r=await fetch(path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const j=await r.json();return j;}
document.getElementById('save').onclick=async()=>{const e=document.getElementById('token');const value=e.value;e.value='';out.textContent=JSON.stringify(await call('/setup/ma-token',{token:value}),null,2);};
document.getElementById('qr').onclick=async()=>{const j=await call('/auth/qrcode',{});account=j.account_id||'';if(j.success){document.getElementById('image').src=j.qrcode_url;document.getElementById('link').href=j.login_url;out.textContent='请使用小米账号扫码，随后点击检查扫码结果';}else out.textContent='获取二维码失败';};
document.getElementById('poll').onclick=async()=>{const j=await call('/auth/qrcode/poll',{account_id:account});if(j.account_id)account=j.account_id;out.textContent=JSON.stringify(j,null,2);};
document.getElementById('status').onclick=async()=>{out.textContent=JSON.stringify(await call('/auth/status'),null,2);};
</script>`;
export function startAdmin(){return https.createServer({key:fs.readFileSync(root+'/key.pem'),cert:fs.readFileSync(root+'/cert.pem')},async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 let pass='';try{const value=Buffer.from((req.headers.authorization||'').replace(/^Basic /,''),'base64').toString();pass=value.slice(value.indexOf(':')+1);}catch{}
 if(!equal(pass,token)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Independent MA setup"'});res.end();return;}
 const path=new URL(req.url,'https://localhost').pathname;
 if(req.method==='GET'&&path==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
 if(req.method==='POST'&&req.headers.origin&&!['https://127.0.0.1:19778','https://localhost:19778'].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
 let raw='';for await(const c of req){raw+=c;if(Buffer.byteLength(raw)>16384){res.writeHead(413);res.end();return;}}
 if(path==='/setup/ma-token'&&req.method==='POST'){
  try{const t=JSON.parse(raw).token;if(typeof t!=='string'||t.length<32||/[\r\n]/.test(t))throw Error();
   const {default:WebSocket}=await import('ws');const ws=new WebSocket(process.env.MA_WS_URL || (()=>{throw Error('ma_ws_url_required')})());
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{ws.terminate();reject(Error());},10000);ws.on('error',()=>{clearTimeout(timer);reject(Error());});ws.on('open',()=>ws.send(JSON.stringify({message_id:1,command:'auth',args:{token:t}})));ws.on('message',d=>{let j;try{j=JSON.parse(d.toString());}catch{return;}if(j.message_id===1){clearTimeout(timer);ws.close();if(j.error_code!==undefined)reject(Error());else resolve();}});});
   fs.writeFileSync(root+'/ma-token.tmp',t,{mode:0o600});fs.renameSync(root+'/ma-token.tmp',root+'/ma-token');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({success:true,message:'专用令牌认证成功且已独立保存；映射仍未设置，监控与播放未启用。'}));
  }catch{res.writeHead(400,{'Content-Type':'application/json'});res.end('{"success":false,"error":"token_validation_failed"}');}return;
 }
 if(!allowed.has(path)||!((path==='/auth/status'&&req.method==='GET')||(path!=='/auth/status'&&req.method==='POST'))){res.writeHead(404);res.end();return;}
 const upstream=http.request({host:'127.0.0.1',port:8776,path,method:req.method,headers:{authorization:'Bearer '+token,'Content-Type':'application/json'}},r=>{res.writeHead(r.statusCode,{'Content-Type':'application/json'});r.pipe(res);});upstream.on('error',()=>{res.writeHead(502);res.end('{}');});upstream.end(raw);
 }).listen(19778,'127.0.0.1');}
if(process.argv[1]?.split('/').pop()==='ma-admin.mjs')startAdmin();
