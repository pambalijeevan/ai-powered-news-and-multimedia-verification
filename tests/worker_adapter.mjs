import {parentPort} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
globalThis.self=globalThis;
self.postMessage=msg=>parentPort.postMessage(msg);
self.addEventListener=(type,fn)=>{if(type==='message')parentPort.on('message',data=>fn({data}));};
const realFetch=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{
  const parsed=new URL(url);
  if(parsed.protocol==='file:'){
    const bytes=await readFile(parsed);
    return new Response(bytes,{status:200,headers:{'Content-Length':String(bytes.length),'Content-Type':'application/octet-stream'}});
  }
  throw new Error('Network disabled during local worker test');
};
await import('../detector-worker.js');
parentPort.postMessage({adapterReady:true});
