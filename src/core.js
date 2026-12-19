import {extractReceiptDetailed,formatReceipt} from './structured.js';

export function createCore({init,toCanvas,maxSide=1920,onProgress=()=>{}}){
 if(!Number.isInteger(maxSide)||maxSide<320||maxSide>4096)throw new RangeError('maxSide must be an integer between 320 and 4096');
 if(typeof onProgress!=='function')throw new TypeError('onProgress must be a function');
 let adapter=null,queue=Promise.resolve(),closed=false,closing=null;
 const report=message=>{try{onProgress(message)}catch{/* progress listeners cannot interrupt OCR */}};
 function enqueue(job){if(closed)return Promise.reject(new Error('ReceiptParser is disposed'));const result=queue.then(job);queue=result.catch(()=>{});return result}
 async function ensure(signal){signal?.throwIfAborted();if(!adapter)adapter=await init(report,signal);return adapter}
 async function recognize(image,signal){
  signal?.throwIfAborted();
  const surface=await toCanvas(image,maxSide);
  try{signal?.throwIfAborted();const engine=await ensure(signal),result=await engine.recognize(surface,signal);signal?.throwIfAborted();return {...extractReceiptDetailed(result.text,result.blocks),blocks:result.blocks??[]}}
  finally{surface.width=0;surface.height=0}
 }
 return {
  ready(options={}){return enqueue(async()=>{await ensure(options.signal)})},
  parse(image,options={}){return enqueue(async()=>{
   const {format='json'}=options;
   if(format!=='json'&&format!=='csv')throw new TypeError('format must be "json" or "csv"');
   return formatReceipt((await recognize(image,options.signal)).receipt,options)
  })},
  parseDetailed(image,options={}){return enqueue(()=>recognize(image,options.signal))},
  dispose(){if(closing)return closing;closed=true;closing=queue.then(async()=>{const engine=adapter;adapter=null;if(engine)await engine.close()});return closing}
 };
}
