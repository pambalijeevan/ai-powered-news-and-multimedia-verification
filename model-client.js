// A single reusable model worker per page. Pending messages cannot leak across cancellation,
// timeout, crash or reinitialization. A failed request is never replaced with a fake score.
export class ModelClient {
  constructor({createWorker,onProgress=()=>{},onClosed=()=>{},initTimeout=120000,predictTimeout=60000}){
    this.createWorker=createWorker;
    this.onProgress=onProgress;
    this.onClosed=onClosed;
    this.initTimeout=initTimeout;
    this.predictTimeout=predictTimeout;
    this.worker=null;
    this.pending=new Map();
    this.counter=0;
  }
  ensure(){
    if(this.worker)return this.worker;
    const w=this.createWorker();
    this.worker=w;
    w.onmessage=({data})=>{
      if(this.worker!==w)return;
      const request=this.pending.get(data?.requestId);
      if(!request)return;
      if(data.status==='progress'){this.onProgress(data);return;}
      this.pending.delete(data.requestId);
      clearTimeout(request.timer);
      if(data.status==='error'){request.reject(new Error(data.message||'Local inference failed.'));this.close('Model request failed.');return;}
      request.resolve(data);
    };
    w.onerror=e=>{if(this.worker===w)this.close(e.message||'The model worker could not start.');};
    w.onmessageerror=()=>{if(this.worker===w)this.close('The browser could not read the model response.');};
    return w;
  }
  request(action,extra={},transfer=[]){
    const w=this.ensure(),requestId=++this.counter;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{
        if(this.pending.has(requestId))this.close(action==='init'?'The model took too long to initialize. Retry or use a faster browser.':'The inference took too long. Retry or reduce video frame count.');
      },action==='init'?this.initTimeout:this.predictTimeout);
      this.pending.set(requestId,{resolve,reject,timer});
      try{w.postMessage({action,requestId,...extra},transfer);}
      catch(e){this.close('The browser could not send data to the model: '+e.message);}
    });
  }
  close(reason='Scan cancelled.'){
    const w=this.worker;
    this.worker=null;
    w?.terminate();
    for(const request of this.pending.values()){clearTimeout(request.timer);request.reject(new Error(reason));}
    this.pending.clear();
    this.onClosed();
  }
}
