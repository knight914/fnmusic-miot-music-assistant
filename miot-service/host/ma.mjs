import './crypto.mjs';
import {safeMAWarning} from './ma-log.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createCompanion} from './ma-companion.mjs';
import {createStorage} from './storage.mjs';
import {installHostFetch} from './fetch.mjs';
import {installSongloft} from './songloft.mjs';

export async function startMAHost(env = process.env) {
  if (env.MUSIC_BACKEND !== 'ma') throw Error('explicit_ma_mode_required');
  const host=env.MIOT_HOST || '127.0.0.1';
  if (!/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)) throw Error('private_bind_required');
  const token=env.MIOT_TOKEN || '';
  if(token.length<32) throw Error('independent_host_token_required');
  const companion = createCompanion(env.MIOT_COMPANION_SECRET, token);
  if(!env.MIOT_DATA_DIR || !path.isAbsolute(env.MIOT_DATA_DIR)) throw Error('independent_data_dir_required');
  fs.mkdirSync(env.MIOT_DATA_DIR,{recursive:true,mode:0o700});
  const log={info:m=>console.log(`[ma-host] ${m}`),warn:m=>console.warn(safeMAWarning(m)),error:()=>console.error('[ma-host] operation_error')};
  const storage=createStorage(path.join(env.MIOT_DATA_DIR,'storage.json'),log);
  const forbidden=new Proxy({}, {get(){return async()=>{throw Error('legacy_music_disabled_in_ma_host')}}});
  installHostFetch();
  // The SDK shim is retained only for original authentication/storage/net APIs.
  // Any accidental legacy library call fails; no adapter, gateway, scanner,
  // token resolver, media stream or subprocess is imported or constructed.
  installSongloft({cfg:{token,port:Number(env.MIOT_PORT||8776)},storage,music:forbidden,log});
  const bundle=env.MIOT_DIST || path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../bundle/main.js');
  // Independent setup token file overrides only this process, never API output.
  if (env.MA_TOKEN_FILE && fs.existsSync(env.MA_TOKEN_FILE)) process.env.MA_TOKEN=fs.readFileSync(env.MA_TOKEN_FILE,'utf8').trim();
  await import(pathToFileURL(bundle).href);
  await globalThis.onInit();
  const auth=req=>{const value=String(req.headers.authorization||'');const expected=`Bearer ${token}`;return Buffer.byteLength(value)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(value),Buffer.from(expected));};
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if (await companion(req, res, () => globalThis.onHTTPRequest({method:'GET',path:'/ma/status',headers:{},query:'',body:'',remoteAddr:''}))) return;
    if(!auth(req)){res.writeHead(401);res.end('unauthorized');return;}
    try{
      const u=new URL(req.url,'http://localhost');
      let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>65536){res.writeHead(413);res.end();return;}}
      const result=await globalThis.onHTTPRequest({method:req.method,path:u.pathname,headers:req.headers,query:u.search.slice(1),body,remoteAddr:req.socket.remoteAddress||''});
      // Never serve files or old song streams through this host.
      if(result?.serveFile){res.writeHead(409);res.end('ma_mode_unsupported');return;}
      res.writeHead(result?.statusCode??200,result?.headers||{});res.end(result?.body??'');
    }catch{res.writeHead(500);res.end('{"error":"ma_request_failed"}');}
  });
  // v1 independent host exposes HTTP only; reject every WS upgrade, including
  // old player/chat WS endpoints. Conversation polling is internal, unaffected.
  server.on('upgrade',(_req,socket)=>socket.destroy());
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(env.MIOT_PORT||8776),host,resolve)});
  let stopped=false;
  return {address:server.address(),async close(){if(stopped)return;stopped=true;await globalThis.onDeinit();await new Promise(r=>server.close(r));}};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const app=await startMAHost();
  const shutdown=()=>void app.close().then(()=>process.exit(0));
  process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
  console.log('[ma-host] ready (authenticated private HTTP; no playback on startup)');
}
