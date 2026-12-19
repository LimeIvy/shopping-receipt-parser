import {createCanvas as canvas,prepareImage,tileRanges} from './preprocess.js';
// Real, client-side OCR adapters. Model files are public Apache-2.0 releases.
const HF='https://huggingface.co/';
const config={
  v6:{det:HF+'PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/28fe589/inference.onnx',rec:HF+'PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/b8f84f0/inference.onnx',dict:HF+'PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/b8f84f0/inference.yml',threshold:.2,score:.45,unclip:1.4}
};
async function resource(url,type,options,signal){
  signal?.throwIfAborted();
  let cache=null;
  if(options.cache!==false){try{cache=await globalThis.caches?.open('receipt-ocr-models-v1')}catch{}}
  let response,cacheWrite;
  try{response=await cache?.match(url)}catch{}
  if(!response){
    const timeout=AbortSignal.timeout(options.timeoutMs??180000);
    response=await fetch(url,{signal:signal?AbortSignal.any([signal,timeout]):timeout});
    if(!response.ok)throw new Error('モデル取得失敗 HTTP '+response.status+' ('+url.split('/').pop()+')');
    cacheWrite=cache?.put(url,response.clone()).catch(()=>{});
  }
  if(!options.onDownloadProgress||!response.body){const value=await response[type]();await cacheWrite;return value}
  const total=Number(response.headers.get('content-length'))||null;
  const reader=response.body.getReader(),chunks=[];let loaded=0;
  try{while(true){signal?.throwIfAborted();const {done,value}=await reader.read();if(done)break;chunks.push(value);loaded+=value.byteLength;try{options.onDownloadProgress({url,loaded,total})}catch{}}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  await cacheWrite;
  const blob=new Blob(chunks);return type==='text'?blob.text():blob.arrayBuffer();
}
function tensor(ort,c,kind,validWidth=c.width){const ctx=c.getContext('2d',{willReadFrequently:true});const rgba=ctx.getImageData(0,0,c.width,c.height).data;const n=c.width*c.height,out=new Float32Array(3*n),mean=[.485,.456,.406],sd=[.229,.224,.225];for(let i=0;i<n;i++){if(kind==='rec'&&i%c.width>=validWidth)continue;for(let ch=0;ch<3;ch++){const v=rgba[i*4+2-ch]/255;out[ch*n+i]=kind==='det'?(v-mean[ch])/sd[ch]:(v-.5)/.5}}return new ort.Tensor('float32',out,[1,3,c.height,c.width])}
export function decodeCTC(data,dims,dict){const classes=dims.at(-1),steps=dims.at(-2);if(classes!==dict.length+1&&classes!==dict.length+2)throw new Error('辞書とモデルのクラス数が不一致: '+classes+' / '+dict.length);let s='',previous=-1,score=0,count=0;for(let t=0;t<steps;t++){let id=0,best=-Infinity;for(let j=0;j<classes;j++){const v=data[t*classes+j];if(v>best){id=j;best=v}}if(id&&id!==previous){s+=dict[id-1]??' ';score+=best;count++}previous=id}return {text:s,confidence:count?Math.max(0,Math.min(1,score/count)):0}}
function getBoxes(data,w,h,srcW,srcH,cfg){const n=w*h,seen=new Uint8Array(n),queue=new Int32Array(n),boxes=[];for(let k=0;k<n;k++){if(seen[k]||data[k]<cfg.threshold)continue;let head=0,tail=1,minX=w,maxX=0,minY=h,maxY=0,sum=0;queue[0]=k;seen[k]=1;while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);sum+=data[i];for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1]){if(j>=0&&!seen[j]&&data[j]>=cfg.threshold){seen[j]=1;queue[tail++]=j}}}const bw=maxX-minX+1,bh=maxY-minY+1;if(bw<3||bh<3||tail<9||sum/tail<cfg.score)continue;const pad=bw*bh*cfg.unclip/(2*(bw+bh));const l=Math.max(0,(minX-pad)*srcW/w),top=Math.max(0,(minY-pad)*srcH/h),r=Math.min(srcW,(maxX+1+pad)*srcW/w),b=Math.min(srcH,(maxY+1+pad)*srcH/h);boxes.push({x:l,y:top,w:r-l,h:b-top})}return boxes.slice(0,400)}
export function groupRows(blocks){const rows=[];const ordered=[...blocks].sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2));for(const block of ordered){let row=rows.find(r=>Math.abs(r.cy-(block.y+block.h/2))<Math.max(3,Math.min(r.h,block.h)*.48));if(!row){row={cy:block.y+block.h/2,h:block.h,items:[]};rows.push(row)}row.items.push(block)}return rows.sort((a,b)=>a.cy-b.cy).map(r=>r.items.sort((a,b)=>a.x-b.x).map(x=>x.text).join(' ')).join('\n')}
async function releaseSessions(...sessions){
  const results=await Promise.allSettled(sessions.filter(Boolean).map(session=>session.release()));
  const failed=results.find(result=>result.status==='rejected');
  if(failed)throw failed.reason;
}

async function paddle(progress,options,signal,provider){
  signal?.throwIfAborted();
  const cfg={...config.v6};
  for(const key of ['det','rec','dict']){
    if(options.modelUrls?.[key]!==undefined)cfg[key]=options.modelUrls[key];
  }
  if(options.timeoutMs!==undefined&&(!Number.isSafeInteger(options.timeoutMs)||options.timeoutMs<=0||options.timeoutMs>2147483647))throw new RangeError('timeoutMs must be a positive integer up to 2147483647');
  progress(`ONNX Runtimeを初期化中 (${provider})`);
  const ort=provider==='webgpu'?await import('onnxruntime-web/webgpu'):await import('onnxruntime-web/wasm');
  // ORT configuration is shared by all sessions in this module.
  if(options.wasmPaths!==undefined)ort.env.wasm.wasmPaths=options.wasmPaths;
  ort.env.wasm.numThreads=1;
  let det,rec;
  try{
    progress('文字検出モデルを取得・初期化中');
    const sessionOptions={executionProviders:[provider]};
    det=await ort.InferenceSession.create(await resource(cfg.det,'arrayBuffer',options,signal),sessionOptions);
    progress('文字認識モデルを取得・初期化中');
    rec=await ort.InferenceSession.create(await resource(cfg.rec,'arrayBuffer',options,signal),sessionOptions);
    const yaml=await import('js-yaml');
    const y=yaml.load(await resource(cfg.dict,'text',options,signal));
    const characters=y?.PostProcess?.character_dict;
    if(!Array.isArray(characters)||!characters.length)throw new Error('文字辞書が不正です');
    const dict=characters.map(String);
    signal?.throwIfAborted();
    async function recognizeTile(src,signal){
        signal?.throwIfAborted();
        const dw=Math.max(32,Math.round(src.width/32)*32),dh=Math.max(32,Math.round(src.height/32)*32);
        const dcanvas=canvas(dw,dh);
        let boxes,dt,out;
        try{
          dcanvas.getContext('2d').drawImage(src,0,0,dw,dh);
          progress('文字領域を検出中');
          dt=tensor(ort,dcanvas,'det');
          out=await det.run({[det.inputNames[0]]:dt});
          signal?.throwIfAborted();
          const map=out[det.outputNames[0]],mapW=map.dims.at(-1),mapH=map.dims.at(-2);
          boxes=getBoxes(map.data,mapW,mapH,src.width,src.height,cfg);
        }finally{
          dt?.dispose();
          if(out)Object.values(out).forEach(t=>t.dispose());
          dcanvas.width=0;dcanvas.height=0;
        }
        const blocks=[];
        for(let i=0;i<boxes.length;i++){
          signal?.throwIfAborted();
          const b=boxes[i];
          if(i%5===0)progress('文字を認識中 '+(i+1)+' / '+boxes.length);
          const rw=Math.max(1,Math.min(3200,Math.ceil(48*b.w/b.h))),padded=Math.max(320,Math.ceil(rw/8)*8);
          const crop=canvas(padded,48);
          let rt,ro;
          try{
            crop.getContext('2d').drawImage(src,b.x,b.y,b.w,b.h,0,0,rw,48);
            rt=tensor(ort,crop,'rec',rw);
            ro=await rec.run({[rec.inputNames[0]]:rt});
            signal?.throwIfAborted();
            const t=ro[rec.outputNames[0]],decoded=decodeCTC(t.data,t.dims,dict);
            if(decoded.text.trim())blocks.push({...b,...decoded});
          }finally{
            rt?.dispose();
            if(ro)Object.values(ro).forEach(t=>t.dispose());
            crop.width=0;crop.height=0;
          }
        }
        return blocks;
    }
    return {
      async recognize(src,signal){
        signal?.throwIfAborted();
        const prepared=prepareImage(src,options.preprocess);
        try{
          const ranges=tileRanges(prepared.width,prepared.height,options.preprocess?.tileAspectRatio),blocks=[];
          for(let i=0;i<ranges.length;i++){
            signal?.throwIfAborted();
            const range=ranges[i];
            const tile=ranges.length===1?prepared:canvas(prepared.width,range.height);
            try{
              if(tile!==prepared)tile.getContext('2d').drawImage(prepared,0,range.y,prepared.width,range.height,0,0,prepared.width,range.height);
              const found=await recognizeTile(tile,signal);
              for(const block of found){
                const center=block.y+range.y+block.h/2;
                const start=i===0?0:(range.y+ranges[i-1].y+ranges[i-1].height)/2;
                const end=i===ranges.length-1?prepared.height:(range.y+range.height+ranges[i+1].y)/2;
                if(center>=start&&center<end)blocks.push({...block,y:block.y+range.y});
              }
            }finally{if(tile!==prepared){tile.width=0;tile.height=0}}
          }
          return {text:groupRows(blocks),blocks};
        }finally{if(prepared!==src){prepared.width=0;prepared.height=0}}
      },
      close(){return releaseSessions(det,rec)}
    };
  }catch(e){
    await releaseSessions(det,rec).catch(()=>{});
    throw e;
  }
}
export async function selectOCR(create,progress,mode='auto',signal,gpu=globalThis.navigator?.gpu){
  if(!['auto','wasm','webgpu'].includes(mode))throw new RangeError('executionProvider must be auto, wasm or webgpu');
  signal?.throwIfAborted();
  if(mode==='wasm'||(mode==='auto'&&!gpu))return create('wasm',signal);
  if(!gpu)throw new Error('WebGPU is unavailable in this environment');
  let adapter;
  try{adapter=await create('webgpu',signal)}catch(error){
    signal?.throwIfAborted();
    if(mode==='webgpu')throw error;
    progress('WebGPUの初期化に失敗したためWASMを使用します');
    return create('wasm',signal);
  }
  if(mode==='webgpu')return adapter;
  let usingGPU=true;
  return {
    async recognize(src,operationSignal){
      if(!adapter)adapter=await create('wasm',operationSignal);
      try{return await adapter.recognize(src,operationSignal)}catch(error){
        operationSignal?.throwIfAborted();
        if(!usingGPU)throw error;
        progress('WebGPUの推論に失敗したためWASMで再試行します');
        usingGPU=false;
        const old=adapter;
        adapter=null;
        await old.close().catch(()=>{});
        adapter=await create('wasm',operationSignal);
        return adapter.recognize(src,operationSignal);
      }
    },
    async close(){await adapter?.close()}
  };
}
export const initOCR=(progress,options={},signal)=>selectOCR((provider,operationSignal)=>paddle(progress,options,operationSignal,provider),progress,options.executionProvider,signal);
