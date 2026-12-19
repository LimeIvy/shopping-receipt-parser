import test from 'node:test';
import assert from 'node:assert/strict';
import { selectOCR } from '../src/ocr.js';

test('automatic mode uses WASM when WebGPU is unavailable', async()=>{
 const calls=[];
 await selectOCR(async provider=>calls.push(provider),()=>{},'auto',undefined,null);
 assert.deepEqual(calls,['wasm']);
 await assert.rejects(selectOCR(()=>{},()=>{},'webgpu',undefined,null),/unavailable/);
});

test('automatic mode falls back after GPU initialization fails',async()=>{
 const calls=[];
 const adapter=await selectOCR(async provider=>{
  calls.push(provider);
  if(provider==='webgpu')throw new Error('GPU initialization failed');
  return {recognize:async()=>({text:'ok'})};
 },()=>{},'auto',undefined,{});
 assert.deepEqual(calls,['webgpu','wasm']);
 assert.equal((await adapter.recognize()).text,'ok');
});

test('automatic mode falls back once after GPU inference fails',async()=>{
 const calls=[];let releases=0;
 const adapter=await selectOCR(async provider=>{
  calls.push(provider);
  return {recognize:async()=>{if(provider==='webgpu')throw Error('device lost');return {text:'ok'}},close:async()=>{releases++}};
 },()=>{},'auto',undefined,{});
 assert.equal((await adapter.recognize()).text,'ok');
 assert.equal((await adapter.recognize()).text,'ok');
 assert.deepEqual(calls,['webgpu','wasm']);
 await adapter.close();assert.equal(releases,2);
});

test('explicit GPU mode reports errors and abort does not trigger fallback',async()=>{
 const calls=[];
 const create=async provider=>{calls.push(provider);throw Error('failed')};
 await assert.rejects(selectOCR(create,()=>{},'webgpu',undefined,{}),/failed/);
 const controller=new AbortController();
 const adapter=await selectOCR(async provider=>({recognize:async()=>{controller.abort();throw controller.signal.reason},close:async()=>{}}),()=>{},'auto',undefined,{});
 await assert.rejects(adapter.recognize(null,controller.signal),{name:'AbortError'});
 assert.deepEqual(calls,['webgpu']);
});
