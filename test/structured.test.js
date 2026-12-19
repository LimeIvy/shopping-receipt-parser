import test from 'node:test';
import assert from 'node:assert/strict';
import {extractReceipt, extractReceiptDetailed} from '../src/structured.js';

test('product names beginning with a summary label are retained', () => {
  const receipt = extractReceipt('Sample store\n2026/12/19\n税抜きせんべい 100\n現金払いチケット 200\n合計 300');
  assert.deepEqual(receipt.items, [{name:'税抜きせんべい', amount:100},{name:'現金払いチケット', amount:200}]);
  assert.equal(receipt.total, 300);
});

test('details preserve source text and report missing fields and discrepancies', () => {
  const text = 'Sample store\n牛乳 2点 × 198円 300\n小計 350\n合計 350\n未分類';
  const details = extractReceiptDetailed(text);
  assert.deepEqual(details.receipt, extractReceipt(text));
  assert.equal(details.text, text);
  assert.ok(details.warnings.includes('数量×単価と明細金額が不一致'));
  assert.ok(details.warnings.includes('明細合計と小計が一致しません'));
  assert.ok(details.warnings.includes('購入日が未検出'));
  assert.ok(details.unclassified.includes('未分類'));
});

test('OCR total label variants and payment amounts are recognized', () => {
  const cases = [['合 言計 ¥706',706],['食計 ¥183',183],['合 言十 ¥280',280],['PayPay支払 ￥360',360],['支払金額 ￥1.109',1109]];
  for (const [line,total] of cases) {
    assert.equal(extractReceipt('Sample store\n2026/12/19\n牛乳 100\n'+line).total,total,line);
  }
  assert.equal(extractReceipt('Sample store\n2026/12/19\n牛乳 100\n合計 108\nPayPay支払 ¥50').total,108);
});

test('counted totals and tax breakdown rows are classified without adding products', () => {
  const result = extractReceipt('Sample store\n2026/12/19\n牛乳 100\n小計（税抜8%） ¥100\n消費税等（8%） ¥8\n合計/ 1点 ¥108\nお預り合計 ¥200');
  assert.deepEqual(result.items,[{name:'牛乳',amount:100}]);
  assert.equal(result.total,108);
  assert.equal(extractReceipt('合計 ¥395-)').total,395);
  assert.equal(extractReceipt('決済金額 ¥1.533').total,1533);
  assert.equal(extractReceipt('お預り合計 ¥200').total,null);
});

test('standalone unit price and quantity bind to preceding product name', () => {
  const receipt = extractReceipt('Sample store\n2026/12/19\nサンプルパン\n@180×2点 ¥360軽\n牛乳\n2点 × ¥198 396\n合計 756');
  assert.deepEqual(receipt.items, [{name:'サンプルパン',amount:360},{name:'牛乳',amount:396}]);
  assert.deepEqual(extractReceipt('Sample store\n2026/12/19\n@180×2点 ¥360軽\n合計 360').items, []);
});

test('restaurant customer counts, tax item totals and coupons are not products', () => {
  const receipt = extractReceipt('Sample store\n2026/12/19\n客数: 2\n人数 2名様\nお茶 100\nパン 200\n内税品計 ¥300\nクーポン値引 ¥50\n合計 ¥250');
  assert.deepEqual(receipt.items,[{name:'お茶',amount:100},{name:'パン',amount:200}]);
  assert.equal(receipt.total,250);
  assert.deepEqual(extractReceipt('Sample store\n2026/12/19\nクーポン付きお茶 100\n合計 100').items,[{name:'クーポン付きお茶',amount:100}]);
});

test('product code rows preserve pending name and counted subtotals are recognized', () => {
  const receipt = extractReceipt('Sample store\n2026/12/19\n様\n¥984-\nサンプル帽子\n043 1234567890123\n01,290 X1個 1,290\nサンプルシャツ\n044 1234567890124\n@2,990 X1個 2,990\n小計 2 4,280\n合計 ¥4,280');
  assert.deepEqual(receipt.items,[{name:'サンプル帽子',amount:1290},{name:'サンプルシャツ',amount:2990}]);
  assert.equal(receipt.total,4280);
  assert.deepEqual(extractReceipt('Sample store\n2026/12/19\n牛乳 100\n小計/ 1点 ¥100\n合計 ¥108').items,[{name:'牛乳',amount:100}]);
});

test('spatially aligned prices recover misplaced OCR rows', () => {
  const block=(text,x,y,w=80,h=20)=>({text,x,y,w,h,confidence:.95});
  const blocks=[block('Sample store',0,0,150),block('2026/12/19',0,25,140),block('牛乳',0,60),block('¥100',250,49),block('パン',0,100),block('¥200',250,89),block('お茶',0,140),block('¥300',250,129),block('合計',0,180),block('¥600',250,169)];
  const text='Sample store\n2026/12/19\n¥100\n牛乳\n¥200\nパン\n¥300\nお茶\n¥600\n合計';
  const details=extractReceiptDetailed(text,blocks);
  assert.equal(details.text,text);
  assert.deepEqual(details.receipt.items,[{name:'牛乳',amount:100},{name:'パン',amount:200},{name:'お茶',amount:300}]);
  assert.equal(details.receipt.total,600);
  assert.deepEqual(extractReceiptDetailed(text,blocks.slice(0,1)),extractReceiptDetailed(text));
});

test('store selection ignores receipt headers and joins category descriptors', () => {
  assert.equal(extractReceipt('お問合せ先 https://example.invalid\nサンプル薬局\n2026/12/19\n牛乳 100').storeName,'サンプル薬局');
  assert.equal(extractReceipt('領收書\nSUPERMARKET\nSAMPLE\n2026/12/19\n牛乳 100').storeName,'SUPERMARKET SAMPLE');
  assert.equal(extractReceipt('サンプル商店\n株式会社サンプル東京支店\n2026/12/19\n牛乳 100').storeName,'サンプル商店');
  assert.equal(extractReceipt('領収書\n2026/12/19\n店名: サンプル商店\n牛乳 100').storeName,'サンプル商店');
});
