import {parseLines} from './rules.js';

const normalize=s=>String(s??'').normalize('NFKC').replace(/[‐‑–−]/g,'-').trim();
const datePattern=/(?:20\d\d\s*[年./-]\s*\d{1,2}\s*[月./-]\s*\d{1,2}|令和\s*(?:元|\d{1,2})\s*年)/;
const metadata=/^(?:領収[書証]|レシート|領収金額|適格請求書|登録番号|事業者登録番号|インボイス|電話|TEL|FAX|〒|住所|営業時間|お問[い合]|お客様|お客さま|お買物|レジ|担当|伝票|取引|会員|店番|店舗番号|端末|明細|お買上|お買い上げ|ありがとうございました|ご利用|日時|日付|税|小計|合計|現金|クレジット|お預|お釣|https?:|www\.)/i;
const address=/^(?:東京都|北海道|(?:京都|大阪)府|.{2,3}県|〒)|(?:\d+丁目|\d+番地|\d+-\d+-\d+|\d{2,4}-\d{2,4}-\d{3,4})/;
const noise=/^(?:[\s\d*※#()\-_=・.¥円]+|RECEIPT|THANK YOU|INVOICE|CASH|OPEN|CLOSED)$/i;
const trailingMoney=/(?:\s|¥)\s*[-+]?\d[\d,]*\s*(?:円|[-*※])?$/;
const explicitStore=/^(?:店名|店舗名|店舗)\s*[:：]\s*(.+)$/;
const headerNoise=/^(?:[【(\[]?\s*領[収收]書|[【(\[]?\s*領[収收]証|お客様控え|納品書|毎度ありがとうございます|お[問間]合[わ]?せ先)|(?:https?:\/\/|www\.|お問い合わせ|お問合せ|ありがとうございます|ご利用ください|お客様大歓迎)/i;
const company=/(?:株式会社|有限会社|合同会社|\(株\)|\(有\))/;
function validStore(line){return !!line&&line.length<=80&&/[\p{L}]/u.test(line)&&!metadata.test(line)&&!address.test(line)&&!noise.test(line)&&!headerNoise.test(line)&&!datePattern.test(line)&&!trailingMoney.test(line)&&!/^T\s*\d{13}$/.test(line)&&!/^\d{1,2}:\d{2}/.test(line)}
function selectStore(rows){
 // An explicit store field may follow the transaction date on a receipt.
 for(let i=0;i<Math.min(rows.length,14);i++){
  const explicit=rows[i].match(explicitStore);
  if(explicit&&validStore(explicit[1]))return {index:i,name:explicit[1]};
 }
 // Restrict candidates to the receipt heading, before purchase data starts.
 const header=[];for(let i=0;i<Math.min(rows.length,14);i++){
  const line=rows[i];if(datePattern.test(line)||/^(?:商品名|商品明細|小計|合\s*計|税込合計|現金|お支払)/.test(line))break;
  if(trailingMoney.test(line)&&!metadata.test(line)&&!address.test(line))break;
  if(validStore(line))header.push({index:i,name:line});
 }
 if(!header.length)return null;
 const strong=header.find(x=>/(?:スーパー|マーケット|マート|ストア|ドラッグ|薬局|商店|本店|支店|店舗|[\p{L}]店$)/u.test(x.name));
 const first=header[0];
 const next=header[1];
 // Some signs print a category descriptor on a separate line above the brand.
 if(next&&next.index===first.index+1&&/^(?:SUPERMARKET|[\p{L}\s&]+専門店|[\p{L}\s&]+レストラン)$/i.test(first.name))return {index:first.index,extra:next.index,name:first.name+' '+next.name};
 // A lone glyph can be a logo fragment. Prefer a legible nearby shop heading.
 if(first.name.length===1&&next&&next.name.length>2&&!company.test(next.name)&&!/^\d/.test(next.name))return next;
 // Registered corporate names can also be states of ownership below a logo.
 if(company.test(first.name)&&next&&next.index===first.index+1&&!company.test(next.name)&&/(?:店|薬局|マート|スーパー|商店)$/.test(next.name))return next;
 // Preserve a brand plus adjacent branch name, without making up spelling.
 if(strong&&strong.index===first.index+1&&/店$/.test(strong.name)&&!company.test(strong.name)&&!/(?:スーパー|マーケット|マート|ストア|ドラッグ|薬局|商店)/.test(strong.name))return {index:first.index,extra:strong.index,name:first.name+' '+strong.name};
 return first;
}
function standardize(line){
 // Normalize spaced totals and common receipt-specific price suffixes.
 return line.replace(/^合\s*(?:言計|言十)(?=\s*¥\s*\d)/,'合計')
 .replace(/^(合計|小計)\s*[/／]?\s*\d+\s*(?:点|品)(?=\s*¥\s*\d)/,'$1')
 .replace(/^(合計|小計)\s+\d+(?=\s+(?:¥\s*\d|\d{1,3},\d{3}))/, '$1')
 .replace(/^(合計(?:金額)?\s*¥\s*\d[\d,]*)\s*[-ー]?\s*\)$/,'$1')
 .replace(/^食計(?=\s*¥\s*\d)/,'合計')
 .replace(/(¥\s*\d{1,3})(?:\.\d{3})+(?=\s*円?$)/,m=>m.replaceAll('.',','))
 .replace(/^(税込\s*)?合\s+計/,'$1合計')
 .replace(/^小\s+計/,'小計').replace(/^お\s*支\s*払\s*い?\s*金\s*額/,'お支払金額')
 .replace(/(¥\s*\d[\d,]*)\s*[-ー]\s*$/,'$1')
 .replace(/^令和\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/,(m,y,mo,d)=>`${2018+(y==='元'?1:Number(y))}年${mo}月${d}日`)
}
function parseText(text){
 const rows=String(text??'').split(/\r?\n/).map(normalize).map(standardize).filter(Boolean);
 const store=selectStore(rows);
 const lines=rows.filter((_,i)=>i!==store?.index&&i!==store?.extra);
 // A standalone total label may be followed by a separate price row.
 const merged=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(/^(?:合計(?:金額)?|税込合計|総合計|お支払(?:い)?(?:金額)?|小計)\s*[:：]?$/.test(line)&&/^[¥]?\s*\d[\d,]*\s*円?$/.test(lines[i+1]??'')){merged.push(line+' '+lines[++i]);continue}
  merged.push(line);
 }
 const parsed=parseLines(merged.join('\n'));
 const receipt={storeName:store?.name??null,date:parsed.date,total:parsed.total,items:parsed.items.map(({name,amount})=>({name,amount}))};
 const warnings=[...parsed.warnings,...parsed.items.flatMap(item=>item.warnings)];
 if(!store)warnings.push('店名が未検出');
 return {receipt,warnings,unclassified:parsed.unclassified,text:String(text??'')};
}

// Match separated blocks to their nearest overlapping text row. A receipt may
// be photographed at a slight angle; estimate that offset from price columns.
function layoutText(blocks){
 const entries=blocks.filter(b=>b&&[b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.w>0&&b.h>0&&typeof b.text==='string'&&b.text.trim());
 if(entries.length!==blocks.length||entries.length<2)return null;
 const center=b=>b.y+b.h/2;
 const price=/^[¥￥]\s*\d[\d,]*\s*(?:円|[-*※軽])?$/;
 const slopes=[];
 for(const right of entries.filter(b=>price.test(normalize(b.text)))){
  const candidates=entries.filter(left=>left.x+left.w<=right.x&&/[\p{L}]/u.test(left.text)&&Math.abs(center(left)-center(right))<=Math.min(left.h,right.h));
  candidates.sort((a,b)=>Math.abs(center(a)-center(right))-Math.abs(center(b)-center(right)));
  const left=candidates[0];
  if(left){const dx=right.x+right.w/2-left.x-left.w/2;if(dx>3*Math.max(left.h,right.h))slopes.push((center(right)-center(left))/dx)}
 }
 slopes.sort((a,b)=>a-b);
 const slope=slopes.length>=3?slopes[Math.floor(slopes.length/2)]:0;
 const corrected=b=>center(b)-slope*(b.x+b.w/2);
 const rows=[];
 for(const block of [...entries].sort((a,b)=>corrected(a)-corrected(b))){
  const cy=corrected(block);
  const candidates=rows.filter(row=>Math.abs(row.cy-cy)<=Math.max(3,Math.min(row.h,block.h)*.65)&&row.blocks.every(other=>Math.min(other.x+other.w,block.x+block.w)-Math.max(other.x,block.x)<=Math.min(other.w,block.w)*.1));
  candidates.sort((a,b)=>Math.abs(a.cy-cy)-Math.abs(b.cy-cy));
  const row=candidates[0];
  if(row){row.cy=(row.cy*row.blocks.length+cy)/(row.blocks.length+1);row.h=Math.min(row.h,block.h);row.blocks.push(block)}
  else rows.push({cy,h:block.h,blocks:[block]});
 }
 return rows.sort((a,b)=>a.cy-b.cy).map(row=>row.blocks.sort((a,b)=>a.x-b.x).map(b=>b.text).join(' ')).join('\n');
}

export function extractReceiptDetailed(text,blocks){
 const original=parseText(text);
 if(!Array.isArray(blocks)||!blocks.length)return original;
 // Only use complete OCR block sets. Preserve caller-supplied or partial text.
 const characters=value=>Array.from(normalize(value).replace(/\s/g,'')).sort().join('');
 const arranged=layoutText(blocks);
 if(!arranged||characters(arranged)!==characters(text))return original;
 const candidate=parseText(arranged);
 // Prefer geometry when it recovers missing purchase information without
 // sacrificing an existing field, or resolves an explicitly reported mismatch.
 const before=original.receipt,after=candidate.receipt;
 for(const key of ['storeName','date','total'])if(before[key]!==null&&after[key]===null)return original;
 if(before.total!==null&&after.total!==before.total)return original;
 if(before.date!==null&&after.date!==before.date)return original;
 const mismatch='明細合計と小計が一致しません';
 const reconciled=original.warnings.includes(mismatch)&&!candidate.warnings.includes(mismatch);
 const recoveredTotal=after.total!==null&&before.total===null;
 const amountSum=receipt=>receipt.items.reduce((sum,item)=>sum+item.amount,0);
 const balanced=after.total!==null&&amountSum(after)<=after.total&&Math.abs(after.total-amountSum(after))<Math.abs(after.total-amountSum(before));
 if(reconciled||balanced||recoveredTotal&&after.items.length<=before.items.length)return {...candidate,text:original.text};
 if(recoveredTotal){
  return {...original,receipt:{...before,total:after.total},warnings:original.warnings.filter(w=>w!=='支払合計が未検出')};
 }
 return original;
}

export function extractReceipt(text){
 return extractReceiptDetailed(text).receipt;
}

function csvCell(v,protect){let s=String(v??'');if(protect&&typeof v==='string'&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function toCSV(receipt,{bom=false,excelSafe=true}={}){
 const rows=[['storeName','date','total','productName','amount'],...(receipt.items.length?receipt.items:[{name:null,amount:null}]).map(i=>[receipt.storeName,receipt.date,receipt.total,i.name,i.amount])];
 return (bom?'\ufeff':'')+rows.map(r=>r.map(v=>csvCell(v,excelSafe)).join(',')).join('\r\n');
}
export function formatReceipt(receipt,options={}){
 const format=options.format??'json';
 if(format==='json')return receipt;
 if(format==='csv')return toCSV(receipt,options);
 throw new TypeError('format must be "json" or "csv"');
}
