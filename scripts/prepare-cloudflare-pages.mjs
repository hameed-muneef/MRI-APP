import {readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';

const distDir=join(process.cwd(),'dist');
const maxBytes=25*1024*1024;

async function checkSize(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,entry.name);
    if(entry.isDirectory())await checkSize(path);
    else if(entry.isFile()&&(await stat(path)).size>maxBytes)throw new Error(`Cloudflare Pages file exceeds 25 MiB: ${path}`);
  }
}
await checkSize(distDir);
console.log('Cloudflare Pages build ready: no static asset exceeds 25 MiB.');
