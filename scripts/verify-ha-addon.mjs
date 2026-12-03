#!/usr/bin/env node
// No SSH, deployment, registry write, or production-engine fallback.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const context=path.join(root,'xiaomi_speaker_ma');
const args=new Set(process.argv.slice(2));
for(const arg of args)if(!['--context-build','--docker-build','--non-production-engine'].includes(arg))throw Error('unknown option: '+arg);
function run(cmd,args,cwd=root){const p=spawnSync(cmd,args,{cwd,stdio:'inherit',env:{...process.env,MIOT_SRC:'',MIOT_OUT:''}});if(p.error)throw p.error;if(p.status!==0)throw Error(cmd+' failed: '+p.status);}
function insist(ok,message){if(!ok)throw Error(message);}
function files(dir,prefix=''){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{insist(!e.isSymbolicLink(),'symlink forbidden: '+prefix+e.name);return e.isDirectory()?files(path.join(dir,e.name),prefix+e.name+'/'):[prefix+e.name];}).sort();}
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// Staging is deliberately separate: a stale context must fail, not silently repair itself.
for(const name of ['src','host','build.mjs','package.json','package-lock.json','upstream-data-provenance.json']){
 const source=path.join(root,'miot-service',name),staged=path.join(context,'app',name);
 if(fs.statSync(source).isDirectory()){
  const sourceFiles=files(source);insist(JSON.stringify(sourceFiles)===JSON.stringify(files(staged)),'stale context file list: '+name);
  for(const file of sourceFiles)insist(hash(path.join(source,file))===hash(path.join(staged,file)),'stale context content: '+name+'/'+file);
 }else insist(hash(source)===hash(staged),'stale context: '+name);
}
const all=files(context);
insist(!all.some(f=>/(^|\/)(node_modules|\.git|\.env(?:\..*)?|storage\.json|setup\.json|credentials?\.json|bundle)(\/|$)/i.test(f)),'generated files or credential candidates in context');
for(const name of ['LICENSE','LICENSE.upstream','LICENSE.ws','NOTICE.md'])insist(hash(path.join(root,name))===hash(path.join(context,name)),'license mismatch: '+name);
const provenance=JSON.parse(fs.readFileSync(path.join(context,'app/upstream-data-provenance.json')));
for(const [file,expected]of Object.entries(provenance.files))insist(hash(path.join(context,'app',file))===expected,'trusted resource mismatch: '+file);
const docker=fs.readFileSync(path.join(context,'Dockerfile'),'utf8');
for(const line of docker.split('\n').filter(l=>/^COPY\s/i.test(l)&&!/^COPY\s+--from=/i.test(l))){
 const inputs=line.trim().split(/\s+/).slice(1,-1);
 for(const input of inputs){insist(!input.startsWith('/')&&!input.split('/').includes('..')&&!/^[a-z]+:\/\//i.test(input),'COPY escapes context');if(!input.includes('*'))insist(fs.existsSync(path.join(context,input)),'COPY source missing: '+input);}
}
const config=fs.readFileSync(path.join(context,'config.yaml'),'utf8');
for(const expected of ['name: Xiaomi Speaker Music Assistant','version: 0.1.0','image: ghcr.io/knight914/xiaomi-speaker-ma-{arch}','slug: xiaomi_speaker_ma','  - amd64','  - aarch64','boot: manual','host_network: false','homeassistant_api: false','hassio_api: false','docker_api: false','ingress: true','ingress_port: 8099','stage: experimental'])insist(config.includes(expected),'unsafe/missing app setting: '+expected);
insist(!/^\s*(ports|devices|privileged|full_access|host_pid|host_dbus):/m.test(config),'unexpected host privileges');
const repository=fs.readFileSync(path.join(root,'repository.yaml'),'utf8');
for(const expected of ['name: Xiaomi Speaker Music Assistant','url: https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial','maintainer: knight914'])insist(repository.includes(expected),'missing repository metadata: '+expected);
const installDoc=fs.readFileSync(path.join(root,'docs/HA_APP_STORE_COMPLETE_INSTALL.md'),'utf8');
for(const expected of ['设置 → 应用 → 安装应用','https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial','Home Assistant Container','CI **不能证明**'])insist(installDoc.includes(expected),'incomplete app-store documentation: '+expected);
console.log('PASS: exact staged sources, repository/app metadata, install docs, licenses, COPY boundaries, no state files, manual isolated app.');
if(args.has('--context-build')){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ha-addon-context-'));
 try{
  fs.cpSync(context,path.join(tmp,'context'),{recursive:true});
  const app=path.join(tmp,'context/app');
  run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],app);
  run('npm',['run','build'],app);
  for(const file of files(path.join(app,'host')).filter(f=>f.endsWith('.mjs')))run(process.execPath,['--check',path.join(app,'host',file)],app);
  insist(fs.statSync(path.join(app,'bundle/main.js')).size>0,'empty output');
  console.log('PASS: fresh copied context npm ci + bundle + all host syntax (not a Docker image).');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
if(args.has('--docker-build')){
 insist(args.has('--non-production-engine'),'explicit --non-production-engine assertion required');
 insist(!process.env.DOCKER_HOST&&!process.env.DOCKER_CONTEXT,'unset Docker endpoint overrides; remote engines forbidden');
 const p=spawnSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'});
 insist(p.status===0&&p.stdout.trim().startsWith('unix://'),'only explicitly approved local non-production Unix engine accepted');
 run('docker',['version']);
 for(const arch of ['amd64','arm64'])run('docker',['build','--pull','--platform','linux/'+arch,'--tag','xiaomi-speaker-ma:local-validation-'+arch,context]);
 console.log('PASS: local amd64/arm64 Docker builds; no image pushed, no container started.');
}
