import {aggregate,percentages,similarity,createPdf} from './extension-core.js';
const modes=document.getElementById('vf-modes'),panel=document.getElementById('vf-extension'),root=document.getElementById('root');
let current='image',audioFile=null,refs=[],job=null,report=null,serial=0,audioUrl=null;
const modeButtons=[...modes.querySelectorAll('button[data-mode]')];
const audioSource='https://huggingface.co/nakas/gpttrace-wavlm-audio-v3';
const textSource='https://huggingface.co/onnx-community/tmr-ai-text-detector-ONNX';
const desc={
  audio:{title:'Is this voice AI-generated?',intro:'Analyze audio speech using a pretrained acoustic model on local samples.',labels:['Synthetic / spoof class','Genuine speech class'],model:'GPTTrace WavLM-base-plus v3 (8-bit ONNX)',source:audioSource,license:'CC BY-SA 4.0',limit:'Speech only. The author reports tests on ASVspoof and In-the-Wild; unknown generators, language, replay, noise and codecs can still yield false results. A low synthetic score does not prove authenticity.'},
  text:{title:'Is this text AI-generated?',intro:'Analyze English text using a pretrained authorship classifier and optionally compare it against supplied references.',labels:['AI-written class','Human-written class'],model:'TMR RoBERTa (8-bit ONNX)',source:textSource,license:'MIT',limit:'English prose only. Short, translated, edited or out-of-distribution text can be misclassified. Authorship scores do not verify factual truth or establish plagiarism.'}
};
function sync(){
  const header=root.querySelector('.topbar');
  if(header&&!header.dataset.vfBound){
    header.dataset.vfBound='1';
    header.addEventListener('click',e=>{if(e.target.closest('a')&&['audio','text'].includes(current)){switchMode('image');}});
    new ResizeObserver(()=>document.documentElement.style.setProperty('--vf-header',header.getBoundingClientRect().height+'px')).observe(header);
    document.documentElement.style.setProperty('--vf-header',header.getBoundingClientRect().height+'px');
  }
}
new MutationObserver(sync).observe(root,{childList:true,subtree:true});sync();
function cancel(){serial++;if(job){job.terminate();job=null;}if(panel.querySelector('#vf-run')){panel.querySelector('#vf-run').disabled=false;panel.querySelector('#vf-cancel').hidden=true;}}
function switchMode(kind){
  if(kind===current&&panel.dataset.mode===kind)return;
  if(root.querySelector('#tab-image')?.disabled){return;}
  cancel();if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}current=kind;report=null;
  modeButtons.forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.mode===kind));b.classList.toggle('selected',b.dataset.mode===kind);});
  const visual=kind==='image'||kind==='video';
  root.classList.toggle('vf-hide-visual',!visual);panel.hidden=visual;
  if(visual){root.querySelector('#tab-'+kind)?.click();panel.dataset.mode='';}
  else{panel.dataset.mode=kind;render(kind);}
}
modeButtons.forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
modes.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const i=modeButtons.findIndex(b=>b.dataset.mode===current),b=modeButtons[(i+(e.key==='ArrowRight'?1:3))%4];b.click();b.focus();});
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
function render(kind){
  audioFile=null;refs=[];report=null;const d=desc[kind];
  panel.innerHTML='<section class="intro"><p class="eyebrow"><span></span> AI-Powered News and Multimedia Verification</p><h1 id="vf-title"></h1><p class="intro-copy" id="vf-intro"></p></section><div class="workspace"><section class="card"><div class="card-header"><div><p class="step-label">STEP 01</p><h2>Choose your input</h2></div><span class="private-tag">Private</span></div><div id="vf-fields"></div><div class="action"><button class="button primary" id="vf-run">Analyze '+kind+'</button><button class="button secondary" id="vf-cancel" hidden>Cancel scan</button></div><div class="progress-box" id="vf-status" role="status" hidden><strong id="vf-stage"></strong><progress id="vf-progress" max="100" value="0"></progress></div><div class="error-box" role="alert" id="vf-error" hidden></div><p class="local-note">Processed entirely in this browser. No API key, account or data upload.</p></section><section class="card results-card"><div class="card-header"><div><p class="step-label">STEP 02</p><h2>Analysis results</h2></div><span class="private-tag" id="vf-state">Awaiting scan</span></div><div id="vf-result" class="vf-result"><p class="vf-placeholder">Choose '+kind+' input and run an analysis.</p></div><button class="button secondary report-button" id="vf-report" hidden>Download PDF report</button></section></div><section class="card vf-method"><h2>Method and limitations</h2><p id="vf-model"></p><p id="vf-limits"></p><a id="vf-model-link" href="#" target="_blank" rel="noopener noreferrer">Model card and license (MIT)</a></section><footer><div><span class="footer-name">VeriFrame</span> · AI-powered multimedia verification</div><span>v2.4 · Privacy-first · No paid inference</span></footer>';
  panel.querySelector('#vf-title').textContent=d.title;panel.querySelector('#vf-intro').textContent=d.intro;
  panel.querySelector('#vf-model').textContent=d.model+'. Local ONNX Runtime Web inference; scores are classifier signals, not calibrated probabilities.';
  panel.querySelector('#vf-limits').textContent=d.limit;
  panel.querySelector('#vf-model-link').href=d.source;panel.querySelector('#vf-model-link').textContent='Model card and license ('+d.license+')';
  const fields=panel.querySelector('#vf-fields');
  if(kind==='audio'){
    fields.innerHTML='<label class="dropzone vf-audio-drop" for="vf-audio"><div class="upload-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"></rect><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"></path></svg></div><h3>Choose a speech recording</h3><p>WAV, MP3, M4A, OGG or browser-supported audio</p><span class="button choose-button">Browse audio</span><small>2–60 seconds, maximum 20 MB. Use a clear voice recording.</small></label><input type="file" id="vf-audio" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac" class="native-file-input"><p id="vf-audio-name" class="vf-hint">No audio selected</p><audio controls hidden id="vf-audio-preview" preload="metadata"></audio>';
    const input=fields.querySelector('#vf-audio'),preview=fields.querySelector('#vf-audio-preview');
    
    function select(f){invalidate();if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=null;audioFile=f||null;preview.hidden=!f;fields.querySelector('#vf-audio-name').textContent=f?f.name+' · '+(f.size/1024/1024).toFixed(2)+' MB':'No audio selected';if(f){audioUrl=URL.createObjectURL(f);preview.src=audioUrl;}}
    input.addEventListener('change',()=>select(input.files[0]));const drop=fields.querySelector('.dropzone');drop.addEventListener('dragover',e=>e.preventDefault());drop.addEventListener('drop',e=>{e.preventDefault();select(e.dataTransfer.files[0]);});
  }else{
    fields.innerHTML='<label class="vf-field-label" for="vf-text">Text to analyze (English)</label><textarea id="vf-text" maxlength="16000" placeholder="Paste at least 50 words of English prose..." rows="8"></textarea><input type="file" id="vf-text-file" accept=".txt,.md,text/plain" class="vf-file"><p class="vf-hint">Paste text or load a plain-text document. Up to 2,040 model tokens per scan.</p><details class="vf-reference" open><summary>Optional: check reference similarity</summary><label class="vf-field-label" for="vf-reference">Paste a reference document</label><textarea id="vf-reference" rows="4" maxlength="100000" placeholder="Paste source text you want to compare against."></textarea><label class="vf-field-label" for="vf-ref-files">Or choose up to five reference documents (.txt or .md)</label><input type="file" id="vf-ref-files" multiple accept=".txt,.md,text/plain" class="vf-file"><p class="vf-hint" id="vf-reference-names">No reference files selected.</p><p class="vf-hint">Exact five-word phrase matching only. This does not search the internet, prove copying, or detect paraphrases.</p></details>';
    fields.querySelector('#vf-text').addEventListener('input',invalidate);fields.querySelector('#vf-reference').addEventListener('input',invalidate);fields.querySelector('#vf-text-file').addEventListener('change',async e=>{invalidate();const f=e.target.files[0];if(!f)return;if(f.size>64000){showError('Text document too large. Paste a smaller section.');return;}const v=await f.text();if(v.length>16000){showError('Text document too long. Paste a smaller section.');return;}fields.querySelector('#vf-text').value=v;});
    fields.querySelector('#vf-ref-files').addEventListener('change',async e=>{invalidate();refs=[];const files=[...e.target.files];if(files.length>5){showError('Choose at most five references.');return;}for(const f of files){if(f.size>350000){showError('Each reference must be under 350 KB.');refs=[];return;}refs.push({name:f.name,text:await f.text()});}fields.querySelector('#vf-reference-names').textContent=refs.length?refs.map(r=>r.name).join(', '):'No reference files selected.';});
  }
  panel.querySelector('#vf-run').addEventListener('click',run);
  panel.querySelector('#vf-cancel').addEventListener('click',()=>{cancel();panel.querySelector('#vf-status').hidden=true;panel.querySelector('#vf-state').textContent='Canceled';});
  panel.querySelector('#vf-report').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(createPdf(report));const a=el('a');a.href=url;a.download='VeriFrame_'+kind+'_report.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);});
}
function invalidate(){cancel();report=null;panel.querySelector('#vf-report').hidden=true;panel.querySelector('#vf-status').hidden=true;panel.querySelector('#vf-error').hidden=true;panel.querySelector('#vf-state').textContent='Awaiting scan';panel.querySelector('#vf-result').replaceChildren(el('p','vf-placeholder','Input changed. Analyze again.'));}
function showError(s){const error=panel.querySelector('#vf-error');error.textContent=s;error.hidden=false;}
function status(stage,value){panel.querySelector('#vf-status').hidden=false;panel.querySelector('#vf-stage').textContent=stage;panel.querySelector('#vf-progress').value=value;}
async function audioParts(file){
  if(!file||file.size===0)throw Error('Choose a non-empty audio file.');
  if(file.size>20*1024*1024)throw Error('Audio exceeds 20 MB.');
  const ctx=new AudioContext({sampleRate:16000});let decoded;
  try{decoded=await ctx.decodeAudioData(await file.arrayBuffer());}catch{throw Error('Audio could not be decoded by this browser. Try PCM WAV or MP3.');}finally{await ctx.close();}
  if(decoded.duration<2||decoded.duration>60)throw Error('Use speech audio between 2 and 60 seconds.');
  if(decoded.sampleRate!==16000)throw Error('Browser could not resample audio to 16 kHz.');
  const mono=new Float32Array(decoded.length);for(let c=0;c<decoded.numberOfChannels;c++){const channel=decoded.getChannelData(c);for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/decoded.numberOfChannels;}
  const total=mono.length,windowSize=64000,count=Math.max(1,Math.min(4,Math.floor(total/windowSize)));
  const parts=Array.from({length:count},(_,i)=>{const start=count===1?0:Math.floor(i*(total-windowSize)/(count-1));const wave=new Float32Array(windowSize);for(let j=0;j<windowSize;j++)wave[j]=mono[(start+j)%total];return {wave,start:start/16000,end:Math.min(total,start+windowSize)/16000};});
  return {parts,duration:decoded.duration};
}
async function run(){
  const kind=current;if(!desc[kind])return;
  const token=++serial;
  panel.querySelector('#vf-error').hidden=true;panel.querySelector('#vf-report').hidden=true;panel.querySelector('#vf-result').replaceChildren(el('p','vf-placeholder','Analyzing local input...'));report=null;
  panel.querySelector('#vf-run').disabled=true;panel.querySelector('#vf-cancel').hidden=false;panel.querySelector('#vf-state').textContent='Analyzing';
  try{
    let data,meta,match;
    if(kind==='audio'){status('Decoding audio on your device',2);const file=audioFile,decoded=await audioParts(file);if(token!==serial)return;data={kind,parts:decoded.parts};meta={name:file.name,duration:decoded.duration};}
    else{const input=panel.querySelector('#vf-text').value.trim();const wordCount=input.match(/[\p{L}\p{N}]+/gu)?.length||0;if(wordCount<50)throw Error('Enter at least 50 words of English prose.');const asciiLetters=(input.match(/[A-Za-z]/g)||[]).length,totalLetters=(input.match(/\p{L}/gu)||[]).length;if(totalLetters&&asciiLetters/totalLetters<0.85)throw Error('This authorship model is designed for English. Use English prose.');const pasted=panel.querySelector('#vf-reference').value.trim();match=similarity(input,[...refs,...(pasted?[{name:'Pasted reference',text:pasted}]:[])]);meta={words:wordCount};data={kind,text:input};}
    job=new Worker('./extension-worker.js',{type:'module'});const active=job;active.onmessage=({data:msg})=>{if(token!==serial)return;if(msg.status==='progress'){status(msg.stage,msg.value);return;}active.terminate();job=null;if(msg.status==='error'){finishError(msg.message);return;}if(msg.status==='result'){try{showResult(kind,msg.result,meta,match);}catch(e){finishError(e.message);}}};active.onerror=e=>{if(token!==serial)return;active.terminate();job=null;finishError(e.message||'Worker error.');};active.postMessage(data,data.parts?data.parts.map(p=>p.wave.buffer):[]);
  }catch(e){if(token===serial)finishError(e.message);}
}
function finishError(message){panel.querySelector('#vf-state').textContent='Not completed';panel.querySelector('#vf-run').disabled=false;panel.querySelector('#vf-cancel').hidden=true;panel.querySelector('#vf-status').hidden=true;panel.querySelector('#vf-result').replaceChildren(el('p','vf-placeholder','No score produced.'));showError(message);}
function fmt(n){return (n*100).toFixed(1)+'%';}
function showResult(kind,result,meta,match){
  const d=desc[kind],a=aggregate(result.parts,kind),p=percentages(a.ai);
  let verdict=a.key==='uncertain'?'Inconclusive':kind==='audio'?(a.key==='ai'?'Likely synthetic / spoofed speech':'Model favors genuine speech'):(a.key==='ai'?'Likely AI-written':'Likely human-written');
  const box=panel.querySelector('#vf-result');box.replaceChildren();
  const v=el('div','verdict-card '+a.key);v.append(el('div','verdict-text',verdict),el('strong','vf-score',p[0]));box.append(v);
  d.labels.forEach((label,i)=>{const row=el('div','vf-score-line');row.append(el('span',null,label),el('strong',null,p[i]));const meter=el('div','bar '+(i?'green':''));const fill=el('span');fill.style.width=p[i];meter.append(fill);box.append(row,meter);});
  const scope=kind==='audio'?result.parts.filter(p=>!p.skip).length+' analyzed speech samples · '+meta.duration.toFixed(1)+'s recording':result.totalTokens+' model tokens · '+result.parts.length+' chunk(s)';
  box.append(el('p','score-disclaimer',scope+'. Class scores sum to 100%; they are not calibrated certainty.'));
  const lines=['VERIFRAME - '+kind.toUpperCase()+' ANALYSIS REPORT','Generated: '+new Date().toLocaleString('en-US'),'Verdict: '+verdict,d.labels[0]+': '+p[0],d.labels[1]+': '+p[1],scope,'','Model: '+d.model,'Source: '+d.source,'License: '+d.license,'Method: '+(kind==='audio'?'Mono speech resampled to 16 kHz; up to four evenly spaced 4-second windows (short clips repeat-padded), per-window zero mean/unit variance; average AI-minus-human logit followed by sigmoid, matching model author inference.':'Official RoBERTa byte-pair tokenizer; chunks of up to 510 content tokens with BOS/EOS; softmax of two logits; average weighted by tokens.'),'Verdict policy: likely AI when score >=80% and every part >=65%; likely genuine/human when score <=20% and every part <=35%; otherwise inconclusive. These are conservative demo gates, not validated thresholds.','Limitations: '+d.limit,'','Model evidence:'];
  if(kind==='audio')lines.splice(2,0,'File: '+meta.name);
  for(const part of result.parts){const name=kind==='audio'?part.start.toFixed(1)+'-'+part.end.toFixed(1)+'s':'Chunk '+part.part;const value=part.skip?'Skipped: insufficient level':fmt(part.ai)+' AI signal';box.append(el('div','vf-evidence',name+': '+value));lines.push(name+': '+value+(part.logits?' | logits [genuine/human, synthetic/AI] '+part.logits.map(x=>x.toFixed(4)).join(', '):''));}
  if(kind==='text'){
    box.append(el('h3','vf-subheading','Reference similarity (separate from AI score)'));
    lines.push('','REFERENCE SIMILARITY - NOT AN AI SCORE','Method: case-insensitive, Unicode-normalized exact five-word sequences. Percent of submitted words covered by any matching phrase from supplied references. Not a web search or evidence of intent.');
    if(!match.assessed){box.append(el('p','score-disclaimer','Not assessed. '+match.reason));lines.push('Not assessed: '+match.reason);}
    else{const summary=fmt(match.score)+' of submitted words overlap ('+match.count+' / '+match.total+')';box.append(el('strong','vf-score',summary));lines.push(summary);for(const s of match.details){box.append(el('div','vf-evidence',s.name+': '+fmt(s.score)));lines.push(s.name+': '+fmt(s.score));for(const e of s.evidence){const quote='Words '+e.startWord+'-'+e.endWord+': '+e.text;box.append(el('blockquote','vf-match',quote));lines.push(quote);}}}
    box.append(el('p','score-disclaimer','Similarity is limited to the supplied reference(s). Repeated common phrases can match, and paraphrasing may not.'));
  }
  lines.push('','Review this result alongside the original source and other evidence. Do not use this model alone for disciplinary or other important decisions.');
  report=lines;panel.querySelector('#vf-report').hidden=false;panel.querySelector('#vf-state').textContent='Scan complete';panel.querySelector('#vf-run').disabled=false;panel.querySelector('#vf-cancel').hidden=true;status('Analysis complete',100);
}
switchMode('image');


