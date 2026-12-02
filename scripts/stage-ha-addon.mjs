// Reproducible allowlist stage, run before publishing a repository branch.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const src=path.join(root,'miot-service'),dest=path.join(root,'xiaomi_speaker_ma');
const provenance=JSON.parse(fs.readFileSync(path.join(src,'upstream-data-provenance.json')));
for(const [file,expected]of Object.entries(provenance.files)){
 const bytes=fs.readFileSync(path.join(src,file));if(createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('trusted_resource_hash_mismatch: '+file);
}
const app=path.join(dest,'app');fs.rmSync(app,{recursive:true,force:true});fs.mkdirSync(app,{recursive:true});
for(const name of ['src','host','build.mjs','package.json','package-lock.json','upstream-data-provenance.json'])fs.cpSync(path.join(src,name),path.join(app,name),{recursive:true});
for(const name of ['LICENSE','LICENSE.upstream','LICENSE.ws','NOTICE.md'])fs.copyFileSync(path.join(root,name),path.join(dest,name));
console.log('Staged trusted application sources and preserved licenses; no image built.');
