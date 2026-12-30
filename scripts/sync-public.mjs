import {cp,mkdir} from 'node:fs/promises';
await mkdir('public',{recursive:true});
for(const name of ['assets','detector-worker.js','detector-core.js'])await cp(name,'public/'+name,{recursive:true,force:true});
