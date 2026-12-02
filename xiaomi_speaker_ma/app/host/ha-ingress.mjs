// Home Assistant Ingress boundary. No forwarded header grants trust.
import http from 'node:http';
import fs from 'node:fs';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const trustedIngress = address => address === '172.30.32.2' || address === '::ffff:172.30.32.2';
export function createIngress({controller, trusted = trustedIngress}) {
 const sessions = new Map();
 const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src https: data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  if(!trusted(req.socket.remoteAddress))return send(403,{error:'ingress_required'});
  const pathname=new URL(req.url,'http://ingress').pathname;
  // Ingress strips its external prefix. Assets and browser API calls stay relative.
  if(req.method==='GET'&&['/','/app.js','/style.css'].includes(pathname)){
   const file=pathname==='/'?'index.html':pathname.slice(1);
   res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':'text/css');
   return res.end(fs.readFileSync(fileURLToPath(new URL('./ha-ui/'+file,import.meta.url))));
  }
  if(pathname==='/api/session'&&req.method==='GET'){
   const id=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');
   for(const [k,v]of sessions)if(v.expires<Date.now())sessions.delete(k);
   if(sessions.size>64)sessions.delete(sessions.keys().next().value);
   sessions.set(id,{csrf,expires:Date.now()+900000});
   // Ingress backend transport is HTTP even when the browser uses HTTPS.
   // Do not infer external TLS from spoofable forwarded headers. Browser requests
   // the stronger flag explicitly; HTTP HA must retain a usable host-only cookie.
   const secure=new URL(req.url,'http://ingress').searchParams.get('secure')==='1';
   res.setHeader('Set-Cookie',`ha_setup=${id}; HttpOnly; SameSite=Strict; Path=${safePrefix(req.headers['x-ingress-path'])}${secure?'; Secure':''}`);
   return send(200,{csrf});
  }
  const id=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('ha_setup='))?.slice(9);
  const session=sessions.get(id);
  if(!session||session.expires<Date.now())return send(401,{error:'session_expired'});
  if(req.method==='GET'&&pathname==='/api/status')return send(200,await controller.status());
  if(req.method!=='POST')return send(404,{error:'not_found'});
  if(!equal(req.headers['x-csrf-token'],session.csrf)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'csrf_rejected'});
  // One use: old requests are never replayed. Re-open session after any POST.
  sessions.delete(id);
  let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16384)return send(413,{error:'body_too_large'});}
  try{const body=JSON.parse(raw);const result=await controller.action(pathname,body);send(200,result);}
  catch{send(400,{error:'setup_operation_failed'});}
 });
 server.on('upgrade',(_req,socket)=>socket.destroy());
 return server;
}
function safePrefix(value){return typeof value==='string'&&/^\/api\/hassio_ingress\/[A-Za-z0-9_-]+\/?$/.test(value)?value.replace(/\/$/,'')+'/':'/';}
