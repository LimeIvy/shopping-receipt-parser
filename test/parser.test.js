import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReceiptText,parseReceiptTextDetailed,toCSV,parseReceipt} from '../src/index.js';
import {createCore} from '../src/core.js';

const text='サンプル商店\n事業者登録番号 T0000000000000\n2026年12月19日(土) 18:20\nポテトチップス ¥118\n値引 -8\n牛乳 2点 × 198円 396\n小計 506\n消費税 40\n合 計 ¥546-\nクレジット ¥546\n有効期限 2027/01/01';
const expected={storeName:'サンプル商店',date:'2026-12-19',total:546,items:[{name:'ポテトチップス',amount:118},{name:'牛乳',amount:396}]};

test('Japanese receipt with discounts, quantity and trailing minus',()=>assert.deepEqual(parseReceiptText(text),expected));
test('CSV has one row per item with repeated receipt metadata',()=>{
 assert.equal(parseReceiptText(text,{format:'csv'}),'"storeName","date","total","productName","amount"\r\n"サンプル商店","2026-12-19","546","ポテトチップス","118"\r\n"サンプル商店","2026-12-19","546","牛乳","396"');
});
test('all missing values remain null, never invented',()=>assert.deepEqual(parseReceiptText('領収書\n登録番号 T0000000000000\n日付不明'),{storeName:null,date:null,total:null,items:[]}));
test('explicit store, era date and split total',()=>{
 assert.deepEqual(parseReceiptText('領収書\n店舗名: サンプル薬局\n令和8年12月19日\nマスク\n¥300\n合計\n¥330'),{storeName:'サンプル薬局',date:'2026-12-19',total:330,items:[{name:'マスク',amount:300}]});
});
test('header skips address and contact',()=>{
 assert.equal(parseReceiptText('領収書\n東京都新宿区1-2-3\nTEL 03-1234-5678\nサンプルスーパー\n2026/12/19\nりんご 100\n合計 108').storeName,'サンプルスーパー');
});
test('brand and branch preserved',()=>assert.equal(parseReceiptText('SAMPLE MART\n新宿店\n2026/12/19\nりんご 100\n合計 108').storeName,'SAMPLE MART 新宿店'));
test('invalid date, expiry date and unrelated payment fields',()=>{
 const r=parseReceiptText('サンプル商店\n2026/02/30\n牛乳 198\n合計 214\n現金 500\nお釣り 286\n有効期限 2027/01/01');assert.equal(r.date,null);assert.equal(r.total,214);
});
test('no item header remains one data row with blanks',()=>assert.equal(toCSV({storeName:'店',date:null,total:0,items:[]}),'"storeName","date","total","productName","amount"\r\n"店","","0","",""'));
test('CSV quotes, comma, newlines, optional BOM and spreadsheet formula guard',()=>{
 const r={storeName:'店,"本店"',date:null,total:0,items:[{name:'=SUM(1,2)\nテスト',amount:0}]};
 assert.equal(toCSV(r,{bom:true}),'\ufeff"storeName","date","total","productName","amount"\r\n"店,""本店""","","0","\'=SUM(1,2)\nテスト","0"');
 assert.ok(toCSV(r,{excelSafe:false}).includes('"=SUM'));
});
test('invalid output format rejected',()=>assert.throws(()=>parseReceiptText(text,{format:'xml'}),TypeError));
test('public text details include receipt and original text',()=>{
 const details=parseReceiptTextDetailed(text);
 assert.deepEqual(details.receipt,expected);assert.equal(details.text,text);assert.ok(Array.isArray(details.warnings));
});
test('image details contain OCR blocks and parsed receipt',async()=>{
 const blocks=[{x:0,y:0,w:20,h:10,text:'サンプル商店',confidence:.9}];
 const p=createCore({init:async()=>({recognize:async()=>({text,blocks}),close:async()=>{}}),toCanvas:async()=>({width:1,height:1})});
 try{const details=await p.parseDetailed('image');assert.deepEqual(details.receipt,expected);assert.deepEqual(details.blocks,blocks);assert.equal(details.text,text)}finally{await p.dispose()}
});
test('node text extraction works; image OCR is browser only',async()=>await assert.rejects(parseReceipt(new Blob(['bad'])),/ブラウザ/));
test('reuses one adapter, serializes calls and releases resources',async()=>{
 let initialized=0,active=0,max=0,released=0;let surfaces=[];
 const p=createCore({init:async()=>{initialized++;return {async recognize(){active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return {text}},async close(){released++}}},toCanvas:async()=>{const x={width:100,height:100};surfaces.push(x);return x}});
 await p.ready();let [a,b]=await Promise.all([p.parse('image'),p.parse('image',{format:'csv'})]);assert.deepEqual(a,expected);assert.equal(typeof b,'string');assert.equal(initialized,1);assert.equal(max,1);assert.ok(surfaces.every(s=>s.width===0&&s.height===0));await p.dispose();await p.dispose();assert.equal(released,1);await assert.rejects(p.parse('image'),/disposed/);
});
test('failed initialization is retryable and invalid format uses no model',async()=>{
 let attempts=0;const p=createCore({init:async()=>{if(++attempts===1)throw Error('offline');return {recognize:async()=>({text}),close:async()=>{}}},toCanvas:async()=>({width:1,height:1})});
 await assert.rejects(p.parse('image',{format:'xml'}),TypeError);assert.equal(attempts,0);await assert.rejects(p.parse('image'),/offline/);assert.deepEqual(await p.parse('image'),expected);await p.dispose();
});

import {decodeCTC,groupRows} from '../src/ocr.js';
test('OCR CTC removes repeats and blank tokens',()=>{
 const output=decodeCTC(new Float32Array([0,1,0,0,1,0,1,0,0,0,1,0,0,0,1]),[1,5,3],['あ','い']);
 assert.equal(output.text,'ああい');
});
test('OCR rows arranged by position',()=>{
 const blocks=[{x:90,y:20,w:20,h:8,text:'198'},{x:0,y:20,w:50,h:8,text:'牛乳'},{x:0,y:0,w:30,h:10,text:'店'}];
 assert.equal(groupRows(blocks),'店\n牛乳 198');
});
