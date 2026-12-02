// Local synthetic browser fixture only; never connects to HA, MA, or Xiaomi.
import http from 'node:http';
import {createIngress} from '../miot-service/host/ha-ingress.mjs';
const child=createIngress({trusted:a=>a==='127.0.0.1',controller:{status:()=>({configured:false}),action:async()=>({success:true})}});
await new Promise(r=>child.listen(0,'127.0.0.1',r));
const prefix='/api/hassio_ingress/synthetic/';
http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(`<iframe id="ingress" src="${prefix}"></iframe>`);return;}
 if(!req.url.startsWith(prefix)){res.writeHead(404);res.end();return;}
 const upstream=http.request({host:'127.0.0.1',port:child.address().port,path:'/'+req.url.slice(prefix.length),method:req.method,headers:{...req.headers,'x-ingress-path':prefix}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});req.pipe(upstream);
}).listen(18764,'0.0.0.0',()=>console.log('synthetic fixture http://127.0.0.1:18764'));
