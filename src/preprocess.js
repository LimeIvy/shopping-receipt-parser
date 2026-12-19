// Conservative document preparation. All geometry is expressed in the prepared canvas.
export function createCanvas(width,height){
 const canvas=typeof document==='undefined'?new OffscreenCanvas(width,height):document.createElement('canvas');
 canvas.width=width;canvas.height=height;return canvas;
}
export function detectPaper(data,width,height){
 const points=[];
 const step=Math.max(1,Math.floor(Math.max(width,height)/400));
 for(let y=0;y<height;y+=step){
  let left=-1,right=-1;
  for(let x=0;x<width;x+=step){const i=4*(y*width+x);if(Math.min(data[i],data[i+1],data[i+2])>205){if(left<0)left=x;right=x}}
  if(right-left>width*.2)points.push({y,left,right});
 }
 if(points.length<height/step*.3)return null;
 const first=points[0],last=points.at(-1);
 if(last.y-first.y<height*.4)return null;
 const average=rows=>({left:rows.reduce((s,r)=>s+r.left,0)/rows.length,right:rows.reduce((s,r)=>s+r.right,0)/rows.length});
 const count=Math.max(1,Math.floor(points.length*.1));
 const top=average(points.slice(0,count)),bottom=average(points.slice(-count));
 if(Math.abs(top.right-top.left)<width*.2||Math.abs(bottom.right-bottom.left)<width*.2)return null;
 return [{x:top.left,y:first.y},{x:top.right,y:first.y},{x:bottom.right,y:last.y},{x:bottom.left,y:last.y}];
}
export function estimateSkew(data,width,height){
 // Horizontal projection variance is greatest when text baselines are horizontal.
 const points=[],step=Math.max(1,Math.floor(Math.max(width,height)/500));
 for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){const i=4*(y*width+x);if(Math.max(data[i],data[i+1],data[i+2])<125)points.push([x,y])}
 if(points.length<100)return 0;
 let best=0,bestScore=0,baseline=0;
 for(let angle=-10;angle<=10;angle++){
  const slope=Math.tan(angle*Math.PI/180),offset=Math.ceil(width*.2),bins=new Float32Array(height+offset*2+2);
  for(const [x,y] of points)bins[Math.round(y-x*slope)+offset]++;
  const score=bins.reduce((sum,n)=>sum+n*n,0);
  if(angle===0)baseline=score;
  if(score>bestScore){bestScore=score;best=angle}
 }
 return bestScore>baseline*1.1?best:0;
}
function warp(source,quad){
 const [a,b,c,d]=quad,w=Math.max(1,Math.round(Math.max(b.x-a.x,c.x-d.x))),h=Math.max(1,Math.round(d.y-a.y));
 const out=createCanvas(w,h),ctx=out.getContext('2d'),input=source.getContext('2d').getImageData(0,0,source.width,source.height),output=ctx.createImageData(w,h);
 // A horizontal-sided trapezoid admits an exact projective mapping.
 const top=b.x-a.x,bottom=c.x-d.x;
 for(let y=0;y<h;y++){
  const v=y/Math.max(1,h-1),t=v*top/(bottom+(top-bottom)*v);
  const sy=Math.round(a.y+(d.y-a.y)*t),left=a.x+(d.x-a.x)*t,right=b.x+(c.x-b.x)*t;
  for(let x=0;x<w;x++){
   const sx=Math.round(left+(right-left)*x/Math.max(1,w-1));
   const from=(Math.min(source.height-1,sy)*source.width+Math.min(source.width-1,sx))*4,to=(y*w+x)*4;
   output.data.set(input.data.subarray(from,from+4),to);
  }
 }
 ctx.putImageData(output,0,0);return out;
}
export function prepareImage(source,options={}){
 let result=source;
 function replace(next){if(result!==source){result.width=0;result.height=0}result=next}
 if(options.crop||options.perspective){
  const data=result.getContext('2d').getImageData(0,0,result.width,result.height).data;
  const quad=detectPaper(data,result.width,result.height);
  if(quad){
   if(options.perspective)replace(warp(result,quad));
   else{
    const x=Math.max(0,Math.floor(Math.min(quad[0].x,quad[3].x)-4)),y=Math.max(0,quad[0].y-4),right=Math.min(result.width,Math.ceil(Math.max(quad[1].x,quad[2].x)+5)),bottom=Math.min(result.height,quad[3].y+5);
    const cropped=createCanvas(right-x,bottom-y);cropped.getContext('2d').drawImage(result,x,y,right-x,bottom-y,0,0,right-x,bottom-y);replace(cropped);
   }
  }
 }
 if(options.deskew){
  const data=result.getContext('2d').getImageData(0,0,result.width,result.height).data,angle=estimateSkew(data,result.width,result.height)*Math.PI/180;
  if(angle){const w=Math.ceil(Math.abs(result.width*Math.cos(angle))+Math.abs(result.height*Math.sin(angle))),h=Math.ceil(Math.abs(result.height*Math.cos(angle))+Math.abs(result.width*Math.sin(angle))),rotated=createCanvas(w,h),ctx=rotated.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.translate(w/2,h/2);ctx.rotate(-angle);ctx.drawImage(result,-result.width/2,-result.height/2);replace(rotated)}
 }
 if(options.contrast){
  const next=createCanvas(result.width,result.height),ctx=next.getContext('2d');ctx.drawImage(result,0,0);const image=ctx.getImageData(0,0,next.width,next.height);
  for(let i=0;i<image.data.length;i+=4){for(let ch=0;ch<3;ch++)image.data[i+ch]=(image.data[i+ch]-128)*1.25+128}
  ctx.putImageData(image,0,0);replace(next);
 }
 return result;
}
export function tileRanges(width,height,ratio){
 if(ratio===undefined)return [{y:0,height}];
 if(!Number.isFinite(ratio)||ratio<1||ratio>8)throw new RangeError('tileAspectRatio must be between 1 and 8');
 const size=Math.max(1,Math.round(width*ratio));
 if(height<=size)return [{y:0,height}];
 const overlap=Math.max(1,Math.floor(size*.15)),tiles=[];
 for(let y=0;y<height;y+=Math.max(1,size-overlap)){const length=Math.min(size,height-y);tiles.push({y,height:length});if(y+length===height)break}
 return tiles;
}
