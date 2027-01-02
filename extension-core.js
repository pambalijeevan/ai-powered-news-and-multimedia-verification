export function aggregate(parts,kind){
  const valid=parts.filter(p=>!p.skip);
  if(!valid.length||valid.some(p=>!Number.isFinite(p.ai)||p.ai<0||p.ai>1||!p.weight))throw Error('No valid model signals.');
  const sum=valid.reduce((s,p)=>s+p.weight,0);let ai=valid.reduce((s,p)=>s+p.ai*p.weight,0)/sum;if(kind==="audio"){const z=valid.reduce((s,p)=>s+p.logits[1]-p.logits[0],0)/valid.length;ai=z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));}
  const low=Math.min(...valid.map(p=>p.ai)),high=Math.max(...valid.map(p=>p.ai));
  const key=ai>=.8&&low>=.65?'ai':ai<=.2&&high<=.35?'real':'uncertain';
  return {ai,real:1-ai,low,high,key};
}
export function percentages(ai){const n=Math.round(ai*1000);return [(n/10).toFixed(1)+'%',((1000-n)/10).toFixed(1)+'%'];}
function words(value){return value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*/gu)||[];}
export function similarity(candidate,refs,n=5){
  const input=words(candidate), valid=refs.map(r=>({...r,words:words(r.text)})).filter(r=>r.words.length>=n);
  if(!valid.length)return {assessed:false,reason:'No supplied reference with at least five words.'};
  if(input.length<n)return {assessed:false,reason:'Submitted text is too short for five-word matching.'};
  const all=new Uint8Array(input.length),details=[];
  for(const r of valid){
    const lookup=new Map();
    for(let i=0;i<=r.words.length-n;i++){const key=r.words.slice(i,i+n).join(' ');if(!lookup.has(key))lookup.set(key,i);}
    const covered=new Uint8Array(input.length);
    for(let i=0;i<=input.length-n;i++){
      if(lookup.has(input.slice(i,i+n).join(' ')))for(let j=0;j<n;j++){covered[i+j]=1;all[i+j]=1;}
    }
    const count=covered.reduce((s,v)=>s+v,0),evidence=[];
    // Join adjacent matched n-grams into readable candidate passages; they may contain multiple separate reference positions.
    for(let i=0;i<covered.length&&evidence.length<6;){
      if(!covered[i]){i++;continue;}let j=i+1;while(j<covered.length&&covered[j])j++;
      evidence.push({startWord:i+1,endWord:j,text:input.slice(i,Math.min(j,i+25)).join(' ')+(j-i>25?' ...':'')});i=j;
    }
    details.push({name:r.name,count,score:count/input.length,evidence});
  }
  const count=all.reduce((s,v)=>s+v,0);return {assessed:true,count,total:input.length,score:count/input.length,details};
}
const safe=s=>String(s).replace(/[\u00b7\u2013\u2014]/g,' - ').replace(/[\u2018\u2019]/g,String.fromCharCode(39)).replace(/[^\x20-\x7E]/g,c=>'[U+'+c.charCodeAt(0).toString(16).toUpperCase()+']');
const escape=s=>s.replace(/([\\()])/g,'\\$1');
export function createPdf(lines){
  const wrapped=[];
  for(const line of lines){const plain=safe(line);if(!plain.trim()){wrapped.push('');continue;}let row='';for(let word of plain.split(/\s+/)){while(word.length>87){if(row){wrapped.push(row);row='';}wrapped.push(word.slice(0,87));word=word.slice(87);}if(row&&(row+' '+word).length>87){wrapped.push(row);row=word;}else row+=(row?' ':'')+word;}if(row)wrapped.push(row);}
  const pages=[];for(let n=0;n<wrapped.length;n+=43)pages.push(wrapped.slice(n,n+43));if(!pages.length)pages.push(['No analysis.']);
  const obj=[null,'<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const refs=[];for(let i=0;i<pages.length;i++){const page=obj.length,content=page+1;refs.push(page+' 0 R');obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+content+' 0 R >>'); const stream='BT /F1 11 Tf 50 790 Td 16 TL '+pages[i].map((p,j)=>(j?'T* ':'')+'('+escape(p)+') Tj').join('\n')+'\nET\nBT /F1 9 Tf 50 34 Td (VeriFrame | Page '+(i+1)+' of '+pages.length+') Tj ET';obj.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');}
  obj[2]='<< /Type /Pages /Count '+pages.length+' /Kids ['+refs.join(' ')+'] >>';let doc='%PDF-1.4\n',offsets=[0];for(let k=1;k<obj.length;k++){offsets[k]=doc.length;doc+=k+' 0 obj\n'+obj[k]+'\nendobj\n';}
  const xref=doc.length;doc+='xref\n0 '+obj.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+obj.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return new Blob([doc],{type:'application/pdf'});
}


