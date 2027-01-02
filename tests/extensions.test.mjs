import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {aggregate,similarity,percentages,createPdf} from '../extension-core.js';

test('exact reference overlap and absence of reference',()=>{
  const input='one two three four five six seven eight nine ten';
  assert.equal(similarity(input,[]).assessed,false);
  assert.equal(similarity(input,[{name:'reference',text:input}]).score,1);
  assert.equal(similarity(input,[{name:'reference',text:'one two three four five six seven eight nine eleven'}]).score,0.9);
  assert.equal(similarity(input,[{name:'reference',text:'entirely distinct unrelated words in different document'}]).score,0);
});
test('scores use audio logit mean and allow mixed results',()=>{
  const a=aggregate([{weight:64000,ai:0.9,logits:[0,Math.log(9)]},{weight:64000,ai:0.1,logits:[0,-Math.log(9)]}],'audio');
  assert.ok(Math.abs(a.ai-.5)<1e-12);assert.equal(a.key,'uncertain');
  assert.deepEqual(percentages(.472),['47.2%','52.8%']);
});
test('new PDF report contains readable evidence and valid xref',async()=>{
  const pdf=await createPdf(['VERIFRAME TEST','Reference similarity: 100%','Not a web search.']).text();
  assert.match(pdf,/^%PDF-1\.4/);assert.match(pdf,/Reference similarity: 100%/);
  const offset=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(offset,offset+4),'xref');
});
test('new model parts reconstruct exact pinned upstream hashes',async()=>{
  const models=[['text_int8.onnx',125855418,'a1ff8a917090467375ceaf47667459e431217d5691df463c57b7194624f3ff79'],['audio_wavlm_int8.onnx',122445679,'81ecdf5bb8b9f7755718a26e16d2d1dbc0087339daaa14666ff3a1f03a513e73']];
  for(const [name,size,hash] of models){
    const digest=createHash('sha256');let total=0;
    for(let i=0;i<Math.ceil(size/(48*1024*1024));i++){const data=await readFile(new URL('../assets/extensions/'+name+'.part'+String(i).padStart(3,'0'),import.meta.url));assert.equal(data.length,Math.min(48*1024*1024,size-total));total+=data.length;digest.update(data);}
    assert.equal(total,size);assert.equal(digest.digest('hex'),hash);
  }
});
