// Real inference regression using copyrighted-content-free FFmpeg test patterns.
// No external media downloads, network, or mock model output.
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {frameTimes,rgbaToFrontierTensor,rgbaToModelTensor,classifyFrames} from '../detector-core.js';
const dir=await mkdtemp(join(tmpdir(),'veriframe-qa-'));
const image=join(dir,'pattern.png'),video=join(dir,'pattern.mp4');
const ff=(args,options={})=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error',...args],{maxBuffer:1e7,...options});
let worker;
try{
 ff(['-f','lavfi','-i','testsrc2=size=320x240:rate=1','-frames:v','1','-threads','1','-y',image]);
 ff(['-f','lavfi','-i','testsrc2=size=320x240:rate=12','-t','3','-c:v','libx264','-pix_fmt','yuv420p','-threads','1','-y',video]);
 worker=new Worker(new URL('./worker_adapter.mjs',import.meta.url),{type:'module'});
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Worker adapter timed out')),30000);
  worker.once('error',reject);worker.on('message',m=>{if(m.adapterReady){clearTimeout(timer);resolve()}});
 });
 let count=0;
 const request=(action,extra={},transfer=[])=>new Promise((resolve,reject)=>{
  const id=++count,timer=setTimeout(()=>{worker.off('message',receive);reject(new Error('Model request timeout'))},120000);
  function receive(m){if(m.requestId!==id||m.status==='progress')return;clearTimeout(timer);worker.off('message',receive);m.status==='error'?reject(new Error(m.message)):resolve(m);}
  worker.on('message',receive);worker.postMessage({action,requestId:id,...extra},transfer);
 });
 assert.equal((await request('init',{kind:'image'})).status,'ready');
 async function predict(file,time){
  const args=[...(time===null?[]:['-ss',String(time)]),'-i',file,'-frames:v','1'];
  const modern=ff([...args,'-vf',"scale='if(gte(iw,ih),440*iw/ih,440)':'if(gte(iw,ih),440,440*ih/iw)':flags=bicubic,crop=384:384",'-pix_fmt','rgba','-f','rawvideo','pipe:1']);
  assert.equal(modern.length,384*384*4);
  const kind=time===null?'image':'video';const tensors=kind==='image'?[rgbaToFrontierTensor(modern)]:[rgbaToFrontierTensor(modern),rgbaToModelTensor(modern)];
  const result=await request('predict',{kind,tensors},tensors.map(x=>x.buffer));
  assert.equal(result.status,'result');assert.equal(result.components.length,kind==='image'?1:2);
  assert(result.components.every(x=>x.rawLogits.length===1));
  assert(result.components.every(c=>c.rawLogits.every(Number.isFinite)));
  assert(Math.abs(result.scores.ai+result.scores.real-1)<1e-6);
  assert(Math.abs(result.scores.ai-result.components.reduce((a,b)=>a+b.ai,0)/result.components.length)<1e-6);
  return {timestamp:time,...result.scores,components:result.components};
 }
 const imageResult=await predict(image,null),frames=[];assert.equal((await request('init',{kind:'video'})).status,'ready');
 for(const time of frameTimes(3,4))frames.push(await predict(video,time));
 assert.equal(frames.length,4);
 console.log(JSON.stringify({purpose:'Functional regression only; synthetic test patterns cannot establish model accuracy.',image:{frames:[imageResult],assessment:classifyFrames([imageResult])},video:{duration:3,sampledFrames:frames,assessment:classifyFrames(frames)}},null,2));
 console.log('PASS: actual local worker, checksum, image pixel inference, four decoded video frame inferences, score aggregation.');
}finally{if(worker)await worker.terminate();await rm(dir,{recursive:true,force:true});}
