import {Tokenizer} from './assets/extensions/package/dist/tokenizers.mjs';
const specs={
  text:{file:'text_int8.onnx',size:125855418,sha:'a1ff8a917090467375ceaf47667459e431217d5691df463c57b7194624f3ff79',name:'TMR RoBERTa'},
  audio:{file:'audio_wavlm_int8.onnx',size:122445679,sha:'81ecdf5bb8b9f7755718a26e16d2d1dbc0087339daaa14666ff3a1f03a513e73',name:'GPTTrace WavLM-base-plus v3'}
};
const sessions=new Map();
let ort, tokenizer;
function progress(stage,value){postMessage({status:'progress',stage,value})}
async function asset(file){const response=await fetch(new URL('./assets/extensions/'+file,import.meta.url),{credentials:'omit'});if(!response.ok)throw Error('Cannot load local asset: '+file);return response}
async function init(kind){
  if(sessions.has(kind))return sessions.get(kind);
  if(!ort){ort=await import('./assets/runtime/ort.wasm.min.mjs');ort.env.wasm.wasmPaths=new URL('./assets/runtime/',import.meta.url).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;}
  let spec=specs[kind];progress('Loading '+spec.name,5);
  const chunkSize=48*1024*1024,bytes=new Uint8Array(spec.size);
  for(let offset=0,index=0;offset<spec.size;offset+=chunkSize,index++){
    const file=spec.file+'.part'+String(index).padStart(3,'0');
    const part=new Uint8Array(await (await asset(file)).arrayBuffer());
    if(part.length!==Math.min(chunkSize,spec.size-offset))throw Error('Invalid model part length: '+file);
    bytes.set(part,offset);progress('Loading '+spec.name,5+Math.round(15*(offset+part.length)/spec.size));
  }
  if(bytes.byteLength!==spec.size)throw Error('Unexpected model length.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==spec.sha)throw Error('Model checksum mismatch.');
  progress('Initializing '+spec.name,22);
  const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  if(session.outputNames.length!==1||(kind==='text'&&!session.outputNames.includes('logits'))){await session.release();throw Error('Model output schema mismatch.')}
  if(kind==='audio'&&session.inputNames.length!==1){await session.release();throw Error('Audio model schema mismatch.')}
  if(kind==='text'&&!session.inputNames.includes('input_ids')){await session.release();throw Error('Text model schema mismatch.')}
  sessions.set(kind,session);return session;
}
function scores(logits){
  const l=Array.from(logits);
  if(l.length!==2||!l.every(Number.isFinite))throw Error('Expected two finite model logits.');
  const max=Math.max(...l), a=Math.exp(l[0]-max),b=Math.exp(l[1]-max);
  return {ai:b/(a+b),real:a/(a+b),logits:l};
}
function ints(ids){return new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]);}
async function run(session,feeds){
  let output;try{output=await session.run(feeds);return scores(output[session.outputNames[0]].data);}finally{Object.values(feeds).forEach(x=>x.dispose());if(output)Object.values(output).forEach(x=>x.dispose());}
}
async function textPredict(text){
  const session=await init('text');
  if(!tokenizer)tokenizer=new Tokenizer(await (await asset('tokenizer.json')).json(),await (await asset('tokenizer_config.json')).json());
  const encoded=tokenizer.encode(text);
  if(encoded.ids[0]!==0||encoded.ids.at(-1)!==2)throw Error('RoBERTa tokenizer special-token mismatch.');
  const body=encoded.ids.slice(1,-1);
  if(body.length<40)throw Error('Use at least 40 tokens of meaningful English prose.');
  if(body.length>2040)throw Error('Text exceeds 2,040 model tokens; split the document into smaller sections.');
  const chunks=[];for(let at=0;at<body.length;at+=510){const content=body.slice(at,at+510); const ids=[0,...content,2];const feeds={};for(const n of session.inputNames){if(n==='input_ids')feeds[n]=ints(ids);else if(n==='attention_mask')feeds[n]=ints(Array(ids.length).fill(1));else if(n==='token_type_ids')feeds[n]=ints(Array(ids.length).fill(0));else throw Error('Unexpected text input: '+n);}
    progress('Analyzing text chunk '+(chunks.length+1),30+Math.round(60*at/body.length));
    const result=await run(session,feeds);chunks.push({...result,weight:content.length,part:chunks.length+1});
  }
  return {parts:chunks,totalTokens:body.length};
}
async function audioPredict(parts){
  const session=await init('audio'),results=[];
  for(let i=0;i<parts.length;i++){
    const part=parts[i], wave=part.wave;
    if(!(wave instanceof Float32Array)||wave.length!==64000)throw Error('Invalid audio segment.');
    const mean=wave.reduce((s,x)=>s+x,0)/wave.length;
    const variance=wave.reduce((s,x)=>s+(x-mean)**2,0)/wave.length;
    if(!Number.isFinite(variance)||variance<0.000001){results.push({start:part.start,end:part.end,skip:true});continue;}
    const normalized=Float32Array.from(wave,x=>(x-mean)/Math.sqrt(variance+1e-7));
    const feeds={};for(const n of session.inputNames){feeds[n]=new ort.Tensor('float32',normalized,[1,normalized.length]);}
    progress('Analyzing speech sample '+(i+1),30+Math.round(60*i/parts.length));
    const result=await run(session,feeds);results.push({...result,start:part.start,end:part.end,weight:wave.length});
  }
  if(!results.some(p=>!p.skip))throw Error('No sufficiently audible speech samples. Use a clear speech clip, not silence or music.');
  return {parts:results};
}
self.onmessage=async({data})=>{
  try{
    const result=data.kind==='text'?await textPredict(data.text):data.kind==='audio'?await audioPredict(data.parts):null;
    if(!result)throw Error('Unknown analysis mode.');
    postMessage({status:'result',result});
  }catch(error){postMessage({status:'error',message:String(error.message||error)});}
};


