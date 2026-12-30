import test from 'node:test';
import assert from 'node:assert/strict';
import {ModelClient} from '../model-client.js';
function setup(timeout=1000){
 const workers=[],progress=[];
 const client=new ModelClient({initTimeout:timeout,predictTimeout:timeout,onProgress:d=>progress.push(d),createWorker:()=>{const w={sent:[],terminate(){this.terminated=true},postMessage(m){this.sent.push(m)}};workers.push(w);return w;}});
 return {client,workers,progress};
}
test('worker resolves matching requests and sends progress',async()=>{
 const {client,workers,progress}=setup();const p=client.request('init'),w=workers[0],id=w.sent[0].requestId;
 w.onmessage({data:{requestId:id,status:'progress',stage:'runtime'}});
 w.onmessage({data:{requestId:id,status:'ready'}});
 assert.equal((await p).status,'ready');assert.equal(progress.length,1);assert.equal(client.pending.size,0);
 client.close();
});
test('fatal worker response closes worker and permits fresh retry',async()=>{
 const {client,workers}=setup();const p=client.request('init'),w=workers[0],id=w.sent[0].requestId;
 w.onmessage({data:{requestId:id,status:'error',message:'broken model'}});
 await assert.rejects(p,/broken model/);assert(w.terminated);
 const p2=client.request('init'),w2=workers[1];
 w.onmessage({data:{requestId:w2.sent[0].requestId,status:'ready'}});
 assert.equal(client.pending.size,1);
 w2.onmessage({data:{requestId:w2.sent[0].requestId,status:'ready'}});
 assert.equal((await p2).status,'ready');client.close();
});
test('cancellation and model startup timeout reject without stale results',async()=>{
 const {client,workers}=setup(15);const p=client.request('init');
 await assert.rejects(p,/too long/);assert(workers[0].terminated);assert.equal(client.pending.size,0);
 const p2=client.request('predict');client.close('cancelled by user');
 await assert.rejects(p2,/cancelled by user/);assert(workers[1].terminated);
});
