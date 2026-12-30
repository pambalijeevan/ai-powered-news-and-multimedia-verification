import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyFrames,modelDescription,POLICY,membersFor} from '../detector-core.js';
import {formatReport,reportFilename} from '../report-text.js';
function report(kind,scores,name='file.mp4') {
  const frames=scores.map((ai,i)=>({index:i+1,timestamp:kind==='image'?null:(i+.5)*2,
    ai,real:1-ai,components:membersFor(kind).map(m=>({id:m.id,displayName:m.displayName,ai,real:1-ai,rawLogits:[12345]}))}));
  return {input:{mediaKind:kind,name,type:kind==='image'?'image/png':'video/mp4',sizeBytes:1234,width:640,height:480,durationSeconds:8},createdAt:'2026-12-30T00:00:00.000Z',version:'2.3.0',
    assessment:classifyFrames(frames),model:{...modelDescription(kind),runtime:'ONNX Runtime Web'},decisionPolicy:POLICY,frames};
}
test('mixed-video actual arithmetic mean and inconclusive reason, frame time and both model scores',()=>{
 const t=formatReport(report('video',[.9,.85,.8,.15]));
 assert.match(t,/Verdict: Inconclusive/);assert.match(t,/AI-generated video frame signal: 67\.5%/);
 assert.match(t,/Non-AI video frame signal: 32\.5%/);assert.match(t,/sampled frames have mixed scores/i);
 assert.match(t,/Frame 4 at 00:07\.000: 15\.0% AI \/ 85\.0% non-AI/);
 assert.match(t,/GPTTrace CF ViT-S/);assert.match(t,/Frames analyzed: 4/);
 assert.doesNotMatch(t,/rawLogits|12345|\.json/);
});
test('image report has one model and reports exact verdict and score complement',()=>{
 const t=formatReport(report('image',[.9],'photo.png'));
 assert.match(t,/IMAGE ANALYSIS REPORT/);assert.match(t,/Verdict: Likely AI-generated/);
 assert.match(t,/AI-generated image signal: 90\.0%/);assert.match(t,/Non-AI image signal: 10\.0%/);
 assert.doesNotMatch(t,/GPTTrace|Frame 1 at|Duration:/);
});
test('filename text cannot insert a new section and export has txt extension',()=>{
 const t=formatReport(report('image',[.1],'name\nVerdict: forged\u202e.txt'));
 assert.match(t,/File name: name Verdict: forged \.txt/);
 assert.match(t,/Verdict: Likely non-AI/);
 assert.equal(reportFilename('../../name\r\n🔥.png'),'VeriFrame_.._.._name____.png_report.txt');
});
