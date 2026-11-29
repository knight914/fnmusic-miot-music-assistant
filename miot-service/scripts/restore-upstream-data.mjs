// Restore genuine upstream tracked resources, never synthesize empty maps.
// node scripts/restore-upstream-data.mjs /path/to/trusted/upstream-checkout
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const revision='82e6ee863d2f70833ad90d6d2113749fc2fca74d';
const source=process.argv[2];
if(!source)throw Error('Pass a checkout of https://github.com/songloft-org/songloft-plugin-miot at '+revision);
if(execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==revision)throw Error('upstream_revision_mismatch');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const files=execFileSync('git',['-C',source,'ls-tree','-r','--name-only',revision,'src/data'],{encoding:'utf8'}).trim().split('\n');
const hashes={};
for(const file of files){
 const bytes=execFileSync('git',['-C',source,'show',`${revision}:${file}`],{maxBuffer:8*1024*1024});
 fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),bytes);
 hashes[file]=createHash('sha256').update(bytes).digest('hex');
}
fs.writeFileSync(path.join(root,'upstream-data-provenance.json'),JSON.stringify({repository:'https://github.com/songloft-org/songloft-plugin-miot',revision,files:hashes},null,2)+'\n');
console.log(`Restored ${files.length} genuine tracked upstream data files at ${revision}`);
