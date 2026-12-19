const nfkc=s=>String(s??'').normalize('NFKC').trim().replace(/[‐‑–−]/g,'-');
const money='[-+]?\\s*[¥￥]?\\s*\\d{1,3}(?:,\\d{3})+|[-+]?\\s*[¥￥]?\\s*\\d+';
const amountPattern=new RegExp('(?:^|\\s|(?=[¥￥]))('+money+')\\s*円?\\s*[※*＊軽]?\\s*$');
function readAmount(line){
 const m=line.match(amountPattern);
 if(!m)return null;
 const value=Number(m[1].replace(/[¥￥,\s]/g,''));
 if(!Number.isSafeInteger(value))return null;
 return {value,head:line.slice(0,m.index).trim()};
}
const summary=/^(?:お買[上い]げ?合計|お買上合計|お支払(?:い)?金額|お支払い|支払(?:い)?金額|決済金額|(?:PayPay|クレジット|カード|電子マネー)支払(?:い)?|支払(?:い)?合計|税込合計|合計(?:金額)?|総合計|小計|税抜(?:き)?小計|商品小計|(?:内税|外税)品計|内消費税|内税|外税|消費税(?:額)?|税額|税|お預(?:かり|り)(?:合計)?|預り|お釣(?:り)?|釣銭|釣り銭|現金|クレジット|カード|電子マネー|ポイント(?:利用|値引き?|付与|対象額|対象金額)?|クーポン(?:値引き?|割引|利用)?|まとめ値引き|割引|値引[き額]?|返品|返金)(?=\s|[:：¥￥+\-\d]|$)(?:\s*[:：]?\s*)/;
const metadata=/^(?:上記正に|但し|領収金額|事業者登録番号|お問い合わせ|お問合せ|有効期限|取引内容|カード会社|商品区分|支払区分|処理区分|承認番号|端末番号|売場|再発行|領収書|レシート|領収証|登録番号|適格請求書|電話|TEL|FAX|レジ|担当|取引|伝票|会員|店[番舗]|端末|承認|カード番号|ご利用|お客様|ありがとうございました|商品点数|買上点数|お買上点数|点数|日付|日時|営業時間|住所|〒|税率|対象|\d+%対象)/i;
const dateRegex=/(20\d{2})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})日?/;
function validDate(m){if(!m)return null;const [y,mo,d]=m.slice(1).map(Number);const date=new Date(Date.UTC(y,mo-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===mo-1&&date.getUTCDate()===d?`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`:null}
// Explicit multiplication with number of purchased packs; '10個入' remains part of the name.
const patterns=[
 /^(.*?)\s+(\d+)\s*(?:点|個|本|袋)?\s*[xX×*]\s*[@¥￥]?\s*([\d,]+)\s*円?$/,
 /^(.*?)\s+[@¥￥]?\s*([\d,]+)\s*円?\s*[xX×*]\s*(\d+)\s*(?:点|個|本|袋)?$/,
 /^(.*?)\s+(\d+)\s*点$/
];
function multiplicationOnly(head){
 return patterns.slice(0,2).some(pattern=>(' '+head).match(pattern)?.[1]==='');
}
function extractItem(head,amount,raw){
 let name=head,quantity=null,unitPrice=null;
 let m=name.match(patterns[0]);if(m){name=m[1];quantity=Number(m[2]);unitPrice=Number(m[3].replaceAll(',',''))}
 else if((m=name.match(patterns[1]))){name=m[1];unitPrice=Number(m[2].replaceAll(',',''));quantity=Number(m[3])}
 else if((m=name.match(patterns[2]))){name=m[1];quantity=Number(m[2])}
 name=name.replace(/^(?:[※*＊]\s*)+/,'').trim();
 if(!name||!/[\p{L}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name))return null;
 return {name,quantity,unitPrice,amount,raw,quantitySource:quantity===null?'unknown':'explicit',warnings:unitPrice!==null&&quantity!==null&&unitPrice*quantity!==amount?['数量×単価と明細金額が不一致']:[]};
}
export function parseLines(text){
 const lines=String(text??'').split(/\r?\n/).map(nfkc).filter(Boolean);
 const out={date:null,total:null,subtotal:null,tax:null,discount:0,items:[],unclassified:[],warnings:[],itemSum:0,subtotalMatch:null};
 let pending=null,seenSummary=false,totalRank=0;
 function clearPending(){if(pending){out.unclassified.push(pending);pending=null}}
 for(const line of lines){
  const dm=line.match(dateRegex);if(dm){if(!/有効期限|賞味期限|消費期限/.test(line))out.date??=validDate(dm);clearPending();continue}
  if(/^(?:\(?\s*(?:小計|税込小計)\s*\(税[抜拔]?\s*(?:8|10)%\)|\(?\s*(?:内)?消[費费]税(?:等|額)?\s*\(?\s*(?:8|10)%)/.test(line)){clearPending();continue}
  const sm=line.match(summary);
  if(sm){clearPending();const label=sm[0].trim();const a=readAmount(line.slice(sm[0].length));if(a&&!a.head){
   if(/値引|割引|クーポン/.test(label)){out.discount-=Math.abs(a.value);continue}
   if(/小計|品計/.test(label)){out.subtotal=a.value;seenSummary=true}
   else if(/合計|支払|決済/.test(label)&&!/^お預/.test(label)){const rank=/税込|総合計|お買|合計金額/.test(label)?3:/^合計/.test(label)?2:1;if(rank>totalRank){out.total=a.value;totalRank=rank}seenSummary=true}
   else if(/税/.test(label)){out.tax=a.value}
  }continue}
  // A product code may appear between the description and quantity/price.
  if(pending&&/^(?:\d{3}\s+)?\d{8,14}$/.test(line))continue;
  if(metadata.test(line)||/^様$/.test(line)||/^(?:客数|人数)(?=\s|[:：\d]|$)/.test(line)||/^\(?\s*(?:8|10)\s*[%％]/.test(line)||/^\(?税合計/.test(line)||/^\d{1,2}:\d{2}/.test(line)||/^\d{4,}$/.test(line)){clearPending();continue}
  if(seenSummary){out.unclassified.push(line);continue}
  const a=readAmount(line);
  if(a&&a.head&&multiplicationOnly(a.head)){
   if(!pending||a.value<0){clearPending();out.unclassified.push(line);continue}
   const item=extractItem(pending+' '+a.head,a.value,pending+' '+line);
   if(item)out.items.push(item);else out.unclassified.push(pending,line);
   pending=null;
  } else if(a&&a.head){
   clearPending();
   if(a.value<0){out.unclassified.push(line);out.warnings.push('負の明細は値引き・返品の可能性があります');continue}const item=extractItem(a.head,a.value,line);
   if(item)out.items.push(item);else out.unclassified.push(line);
  } else if(a&&!a.head&&pending){if(a.value<0){out.unclassified.push(pending,line);out.warnings.push('負の明細は値引き・返品の可能性があります');pending=null;continue}const item=extractItem(pending,a.value,pending+' '+line);if(item)out.items.push(item);else out.unclassified.push(pending,line);pending=null}
  else {clearPending();if(!a&&/[\p{L}]/u.test(line))pending=line;else out.unclassified.push(line)}
 }
 clearPending();
 out.itemSum=out.items.reduce((s,i)=>s+i.amount,0);
 if(out.subtotal!==null){out.subtotalMatch=out.itemSum+out.discount===out.subtotal;if(!out.subtotalMatch)out.warnings.push('明細合計と小計が一致しません')}
 if(out.date===null)out.warnings.push('購入日が未検出');
 if(out.total===null)out.warnings.push('支払合計が未検出');
 if(!out.items.length)out.warnings.push('商品明細が未検出');
 return out;
}
