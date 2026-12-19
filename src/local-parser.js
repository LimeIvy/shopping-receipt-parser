import {initOCR} from './ocr.js';
import {createCore} from './core.js';

async function imageToCanvas(image,maxSide,tileAspectRatio){
 if(typeof document==='undefined'&&typeof OffscreenCanvas==='undefined')throw new Error('画像OCRはブラウザ環境でのみ動作します');
 if(!(image instanceof Blob)||image.size===0)throw new TypeError('画像を File または Blob で指定してください');
 let source,url,close;
 try{
  if(typeof createImageBitmap==='function'){
   try{source=await createImageBitmap(image);close=()=>source.close()}catch{/* Some formats require the HTML image decoder. */}
  }
  if(!source){
   if(typeof Image==='undefined')throw new Error('画像を読み込めません');
   url=URL.createObjectURL(image);source=new Image();
   await new Promise((resolve,reject)=>{source.onload=resolve;source.onerror=()=>reject(new Error('画像を読み込めません'));source.src=url});
  }
  const width=source.naturalWidth??source.width,height=source.naturalHeight??source.height;
  if(!width||!height)throw new Error('画像サイズが不正です');
  // A tiled receipt can retain more horizontal detail, within a bounded pixel budget.
  const limit=tileAspectRatio===undefined?maxSide/Math.max(width,height):Math.min(maxSide/width,16384/height,Math.sqrt(16000000/(width*height)));
  const s=Math.min(1,limit),canvas=typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width*s));canvas.height=Math.max(1,Math.round(height*s));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2Dが利用できません');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return canvas;
 }finally{close?.();if(url)URL.revokeObjectURL(url)}
}

export function createLocalParser(options={}){
 return createCore({maxSide:options.maxSide,onProgress:options.onProgress,init:(progress,signal)=>initOCR(progress,options,signal),toCanvas:(image,maxSide)=>imageToCanvas(image,maxSide,options.preprocess?.tileAspectRatio)});
}
