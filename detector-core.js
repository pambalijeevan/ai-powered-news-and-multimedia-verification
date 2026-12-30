export const FRONTIER_MODEL=Object.freeze({id:'Thermostatic/community-forensics-frontier-detector-2026-08',displayName:'Community Forensics Frontier',filename:'frontier_fp16.onnx',revision:'16db135220b318d811b207db576d90368980b595',size:43778110,sha256:'d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d',license:'MIT',resolution:384,resizeShortEdge:440,normalizeMean:[.485,.456,.406],normalizeStd:[.229,.224,.225],inputName:'images',outputName:'logits',outputLogits:1,calibrationBias:-.7403357915937764,authorThreshold:.65,source:'https://huggingface.co/Thermostatic/community-forensics-frontier-detector-2026-08'});
export const GPTTRACE_MODEL=Object.freeze({id:'nakas/gpttrace-cf-vit-ft-v1',displayName:'GPTTrace CF ViT-S',filename:'gpttrace_int8.onnx',remotePath:'onnx/model_int8.onnx',original:'buildborderless/CommunityForensics-DeepfakeDet-ViT',revision:'207a51024ecfba7c6c1e5839cb3fdf80dc4b8ac1',size:23860732,sha256:'9eeafb1e166965d02071f276effe2e054162908e9ff2896fd557a6768ca5e452',license:'CC-BY-SA-4.0',resolution:384,resizeShortEdge:440,normalizeMean:[.48145466,.4578275,.40821073],normalizeStd:[.26862954,.26130258,.27577711],inputName:'pixel_values',outputName:'logits',outputLogits:1,labels:['AI-generated','non-AI'],source:'https://huggingface.co/nakas/gpttrace-cf-vit-ft-v1'});
export const MODEL=Object.freeze({id:'veriframe-v2.3',displayName:'Frontier image model / Frontier + GPTTrace sampled-frame ensemble',size:FRONTIER_MODEL.size+GPTTRACE_MODEL.size,members:[FRONTIER_MODEL,GPTTRACE_MODEL]});
export function membersFor(kind){if(kind==='image')return [FRONTIER_MODEL];if(kind==='video')return MODEL.members;throw new Error('Unsupported media mode.');}
export function modelDescription(kind){return {...MODEL,members:membersFor(kind),size:membersFor(kind).reduce((n,m)=>n+m.size,0),aggregation:kind==='image'?'Frontier published bias-adjusted sigmoid score.':'Equal arithmetic mean of Frontier published bias-adjusted score and GPTTrace raw sigmoid score per frame.'};}
export const POLICY = Object.freeze({strongAI:0.8,strongReal:0.2,consistentAI:0.65,consistentReal:0.35,minAgreement:0.75});
export const LIMITS = Object.freeze({imageBytes:35*1024*1024,videoBytes:250*1024*1024,maxImagePixels:50e6});
export function logitsToScores(values) {
  if(!values || values.length!==2 || !Number.isFinite(values[0]) || !Number.isFinite(values[1])) throw new Error('Unexpected detector output: expected two finite logits.');
  const max=Math.max(values[0],values[1]);
  const a=Math.exp(values[0]-max),b=Math.exp(values[1]-max);
  return {ai:a/(a+b),real:b/(a+b)};
}
export function classifyFrames(frames) {
  if(!Array.isArray(frames)||!frames.length)throw new Error('No decoded frames were analyzed.');
  const values=frames.map(frame=>frame.ai);
  if(values.some(n=>!Number.isFinite(n)||n<0||n>1))throw new Error('Invalid model score.');
  const ai=values.reduce((s,n)=>s+n,0)/values.length;
  const strongAi=values.filter(n=>n>=POLICY.consistentAI).length;
  const strongReal=values.filter(n=>n<=POLICY.consistentReal).length;
  const min=Math.min(...values),max=Math.max(...values);
  let key='uncertain',label='Inconclusive',reason='The detector did not produce a sufficiently strong, consistent signal.';
  if(ai>=POLICY.strongAI && strongAi/values.length>=POLICY.minAgreement && min>POLICY.strongReal) {
    key='ai';label='Likely AI-generated';reason=values.length===1?'The model strongly favors the synthetic-image class.':'The sampled frames consistently favor the synthetic-image class.';
  }else if(ai<=POLICY.strongReal && strongReal/values.length>=POLICY.minAgreement && max<POLICY.strongAI){
    key='real';label='Likely non-AI';reason=values.length===1?'The model favors the non-AI image class; this is not proof of origin.':'The visual models favor the non-AI class in sampled frames; this is not proof of authenticity.';
  }else if(values.length>1 && max-min>=0.4){
    reason='The sampled frames have mixed scores. The result is intentionally inconclusive.';
  }
  if(key==='uncertain'&&frames.every(f=>Array.isArray(f.components)&&f.components.length===2)){const means=[0,1].map(i=>frames.reduce((sum,f)=>sum+f.components[i].ai,0)/frames.length);if(Math.abs(means[0]-means[1])>=.4)reason='The two detectors disagree substantially. Review the individual model signals; no certain verdict is justified.';}
  return {key,label,reason,ai,real:1-ai,min,max,frameCount:values.length,aiLeaning:strongAi,realLeaning:strongReal};
}
export function frameTimes(duration, desired=8) {
  if(!Number.isFinite(duration)||duration<=0)throw new Error('Video duration is not readable.');
  const count=Math.min(Math.max(1,Math.round(desired)),Math.max(1,Math.ceil(duration*5)));
  return Array.from({length:count},(_,i)=>Math.max(0,Math.min(duration-.001, duration*((i+.5)/count))));
}
export function fileKind(file) {
  const type=(file?.type||'').toLowerCase(),name=(file?.name||'').toLowerCase();
  const imageExt=/\.(jpe?g|png|webp|avif|bmp)$/i;
  const videoExt=/\.(mp4|webm|mov|m4v|mkv|ogv|ogg)$/i;
  const imageMime=/^image\/(jpeg|jpg|png|webp|avif|bmp|x-ms-bmp)$/;
  const videoMime=/^video\/(mp4|webm|quicktime|x-m4v|x-matroska|ogg)$/;
  if(!type||type==='application/octet-stream'||type==='binary/octet-stream'){if(imageExt.test(name))return 'image'; if(videoExt.test(name))return 'video';}
  if(imageMime.test(type)&&!videoExt.test(name))return 'image';
  if(videoMime.test(type)&&!imageExt.test(name))return 'video';
  return null;
}
export function validateFile(file) {
  if(!file || !Number.isFinite(file.size) || file.size<=0) throw new Error('Choose a non-empty image or video file.');
  const kind=fileKind(file);
  if(!kind)throw new Error('This file format is not supported. Choose JPG, PNG, WebP, AVIF, BMP, MP4, WebM or MOV.');
  if(file.size>LIMITS[kind+'Bytes']) throw new Error(kind==='image'?'Image exceeds the 35 MB limit.':'Video exceeds the 250 MB limit.');
  return kind;
}
export function percent(n){return (n*100).toFixed(1)+'%';}
export function formatTime(seconds){
  if(!Number.isFinite(seconds))return '—';
  const ms=Math.round(seconds*1000),sec=Math.floor(ms/1000),m=Math.floor(sec/60),h=Math.floor(m/60);
  return (h?String(h)+':':'')+String(m%60).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
export function humanBytes(n){
  if(n<1024)return n+' B';if(n<1024*1024)return (n/1024).toFixed(1)+' KB';return (n/(1024*1024)).toFixed(1)+' MB';
}
export function rgbaToTensor(rgba,w=224,h=224){
  if(rgba.length!==w*h*4)throw new Error('Unexpected pixel buffer.');
  const plane=w*h,t=new Float32Array(plane*3);
  for(let i=0;i<plane;i++){
    t[i]=rgba[i*4]/127.5-1;t[plane+i]=rgba[i*4+1]/127.5-1;t[2*plane+i]=rgba[i*4+2]/127.5-1;
  }
  return t;
}

export function scorePercentPair(ai){if(!Number.isFinite(ai)||ai<0||ai>1)throw new Error('Invalid score.');const tenth=Math.round(ai*1000);return {ai:(tenth/10).toFixed(1)+'%',real:((1000-tenth)/10).toFixed(1)+'%'};}
export function signalLabels(kind){return kind==='video'?['AI-generated video (frames)','Non-AI video (frames)']:['AI-generated image class','Non-AI image class'];}
export function singleLogitToScores(v){if(!v||v.length!==1||!Number.isFinite(v[0]))throw new Error('Expected one finite AI logit.');const z=v[0],ai=z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));return {ai,real:1-ai};}
export function cropGeometry(width,height){if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Invalid visual dimensions.');const scale=440/Math.min(width,height),w=Math.round(width*scale),h=Math.round(height*scale);return {width:w,height:h,left:Math.floor((w-384)/2),top:Math.floor((h-384)/2),size:384};}
export function rgbaToModelTensor(rgba,w=384,h=384){if(rgba.length!==w*h*4)throw new Error('Unexpected pixel buffer.');const plane=w*h,t=new Float32Array(plane*3);for(let i=0;i<plane;i++)for(let c=0;c<3;c++)t[c*plane+i]=(rgba[i*4+c]/255-GPTTRACE_MODEL.normalizeMean[c])/GPTTRACE_MODEL.normalizeStd[c];return t;}
export function ensembleScores(components){if(!Array.isArray(components)||components.length!==2||components.some(x=>!Number.isFinite(x.ai)||x.ai<0||x.ai>1))throw new Error('Both actual model outputs required.');const ai=(components[0].ai+components[1].ai)/2;return {ai,real:1-ai};}

export function frontierLogitToScores(v){if(!v||v.length!==1||!Number.isFinite(v[0]))throw new Error('Expected Frontier single raw AI logit.');return singleLogitToScores([v[0]+FRONTIER_MODEL.calibrationBias]);}
export function rgbaToFrontierTensor(rgba,w=384,h=384){if(rgba.length!==w*h*4)throw new Error('Unexpected pixel buffer.');const plane=w*h,t=new Float32Array(plane*3);for(let i=0;i<plane;i++)for(let c=0;c<3;c++)t[c*plane+i]=(rgba[i*4+c]/255-FRONTIER_MODEL.normalizeMean[c])/FRONTIER_MODEL.normalizeStd[c];return t;}
export function scoresForMode(components,kind){if(kind==='video')return ensembleScores(components);if(kind==='image'&&Array.isArray(components)&&components.length===1&&Number.isFinite(components[0].ai)&&components[0].ai>=0&&components[0].ai<=1)return {ai:components[0].ai,real:1-components[0].ai};throw new Error('Required detector score unavailable.');}
