// Uses local test images. npm install --no-save --package-lock=false playwright vite
// npx playwright install --with-deps; node test/browser-compat.mjs
import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'vite';
import { readdir } from 'node:fs/promises';
const filenames=await readdir('images').catch(error=>{if(error.code==='ENOENT')return [];throw error});
const filename=filenames.find(name=>/\.(jpe?g|png)$/i.test(name));
const server=await createServer({server:{host:'127.0.0.1',port:8765,strictPort:true}});
await server.listen();
const base='http://127.0.0.1:8765';
const report=[];
try {
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  let browser;
  try {
   browser=await engine.launch();
   for(const worker of [false,true]){
    const page=await browser.newPage();
    try {
     await page.goto(`${base}/test/worker-browser.html?worker=${worker}&provider=wasm${filename?'&image='+encodeURIComponent(filename):''}`);
     await page.waitForFunction(()=>window.ocrValidation?.done,{},{timeout:300000});
     const result=await page.evaluate(()=>window.ocrValidation);
     if(result.error||result.results.length!==1||!result.results[0].blocks)throw Error(JSON.stringify(result));
     report.push({name,worker,provider:'wasm',success:true});
    }catch(error){report.push({name,worker,success:false,error:String(error)});}
    finally{await page.close();}
   }
   const page=await browser.newPage();
   try{
    await page.goto(base);
    const available=await page.evaluate(async()=>!!(await navigator.gpu?.requestAdapter()));
    if(available){
     await page.goto(`${base}/test/worker-browser.html?provider=webgpu${filename?'&image='+encodeURIComponent(filename):''}`);
     await page.waitForFunction(()=>window.ocrValidation?.done,{},{timeout:300000});
     const result=await page.evaluate(()=>window.ocrValidation);
     if(result.error||!result.results[0]?.blocks)throw Error(JSON.stringify(result));
     report.push({name,provider:'webgpu',success:true});
    }else report.push({name,provider:'webgpu',skipped:'No GPU adapter'});
   }catch(error){report.push({name,provider:'webgpu',success:false,error:String(error)});}
   finally{await page.close();}
  }catch(error){report.push({name,success:false,error:String(error)});}
  finally{await browser?.close();}
 }
}finally{await server.close();}
console.log(JSON.stringify(report,null,2));
if(report.some(x=>x.success===false))process.exitCode=1;
