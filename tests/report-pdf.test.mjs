import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyFrames,modelDescription,POLICY,membersFor} from '../detector-core.js';
import {createReportPDF,pdfReportFilename} from '../report-pdf.js';
function fixture(kind,scores,name='sample.mp4'){
 const frames=scores.map((ai,i)=>({index:i+1,timestamp:kind==='image'?null:(i+.5)*2,ai,real:1-ai,components:membersFor(kind).map(m=>({id:m.id,displayName:m.displayName,ai,real:1-ai,rawLogits:[12345]}))}));
 return {input:{mediaKind:kind,name,type:kind==='image'?'image/png':'video/mp4',sizeBytes:1234,width:640,height:480,durationSeconds:40},createdAt:'2026-12-30T00:00:00.000Z',version:'2.3.0',assessment:classifyFrames(frames),model:{...modelDescription(kind),runtime:'ONNX Runtime Web'},decisionPolicy:POLICY,frames};
}
function verify(report){
 const bytes=createReportPDF(report),s=new TextDecoder().decode(bytes);
 assert(s.startsWith('%PDF-1.4\n'));assert(s.endsWith('%%EOF\n'));
 const offset=Number(s.match(/startxref\n(\d+)/)[1]);assert.equal(s.slice(offset,offset+4),'xref');
 const count=Number(s.match(/xref\n0 (\d+)/)[1]);
 const entries=s.slice(offset).split('\n').slice(3,3+count-1);
 entries.forEach((entry,i)=>{const pos=Number(entry.slice(0,10));assert(s.startsWith((i+1)+' 0 obj\n',pos));});
 for(const stream of s.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g))assert.equal(stream[2].length,Number(stream[1]));
 assert.doesNotMatch(s,/rawLogits|12345/);
 return {bytes,s};
}
test('PDF image preserves image verdict, complementary scores and readable evidence',()=>{
 const {s}=verify(fixture('image',[.9],'photo.png'));
 assert.match(s,/Verdict: Likely AI-generated/);assert.match(s,/AI-generated image signal: 90\.0%/);assert.match(s,/Non-AI image signal: 10\.0%/);assert.doesNotMatch(s,/Frame 1 at|GPTTrace/);
});
test('PDF mixed video uses actual 67.5% signal, remains inconclusive and shows timestamps',()=>{
 const {s}=verify(fixture('video',[.9,.85,.8,.15]));
 assert.match(s,/Verdict: Inconclusive/);assert.match(s,/AI-generated video frame signal: 67\.5%/);assert.match(s,/Non-AI video frame signal: 32\.5%/);assert.match(s,/Frame 4 at 00:07\.000: 15\.0% AI \/ 85\.0% non-AI/);assert.match(s,/GPTTrace/);
});
test('20-frame PDF paginates, wraps long names and retains final frame and final report section',()=>{
 const {s}=verify(fixture('video',Array.from({length:20},(_,i)=>i/20),('long-name_'.repeat(17))+'photo(alt).mp4'));
 assert(Number(s.match(/\/Type \/Pages \/Count (\d+)/)[1])>=3);
 assert.match(s,/Frame 20 at 00:39\.000: 95\.0% AI \/ 5\.0% non-AI/);assert.match(s,/End of report/);
 const x=s.matchAll(/BT \/F[12] 10\.5 Tf 1 0 0 1 45 \d+ Tm \((.*)\) Tj ET/g);
 for(const row of x) assert(row[1].replace(/\\([()\\])/g,'$1').length<=80,row[1]);
});
test('PDF filename is safe and source filename remains exact in Unicode metadata',()=>{
 const name='పరీక్ష (test)\\.mp4';
 const {s}=verify(fixture('video',[.5],name));
 assert.match(s,/U\+0C2A/);
 assert.equal(pdfReportFilename('../../file\n.png'),'VeriFrame_.._.._file_.png_report.pdf');
 assert.match(s,/\/Subject <FEFF/);
});
