import { layoutOf } from './layouts.mjs';
import { bankFile } from './bank-files.mjs';
import {postingIndex} from './posting.mjs';
import { jsonRows,mapFields } from './columns.mjs';
import { parseDelimited } from '../../calc/delimited.mjs';

const clean = x => String(x ?? '').replace(/^\uFEFF/,'').trim();
// 帳單前言有時會在同一格說明「日期和金額」。分屬兩欄才可能是交易表頭。
function header(row){
  const date=row.findIndex(c=>/日期|时间|時間|date|取引日|ご利用日|日付|決済日時|交易日|消費日|開立|거래일시|Buchungstag|Fecha|Datum|Data|Bokföringsdag/i.test(c));
  return date>=0&&row.some((c,i)=>i!==date&&/金[額额]|amount|price|花費|收入|支出|debit|credit|gross|order total|支取|提取|提領|金[額额]|发生额|入金|取引|결제|출금액|입금액|Betrag|Débit|Crédit|Montant|Importe|Valor|Importo|Bedrag|Kwota|Belopp|Částka|Paid Out|Money Out|Outflow|Withdrawals/i.test(c));
}
function readRow(row,order,line){
  const values=order?order.map(col=>clean(row[col])):row.map(clean);
  // 先定位再排除空白或未付款的交易。預覽中仍可回到表格原本的位置。
  if(row.excelSource)Object.defineProperty(values,'excelSource',{value:row.excelSource});
  else if(line)Object.defineProperty(values,'sourceRow',{value:line});
  return values;
}
export function table(rows,offset=0) {
  const at=Math.max(rows.slice(0,100).findIndex(header),0);
  return transactions(rows.slice(at).map((r,i)=>readRow(r,null,i&&Number.isSafeInteger(offset)?offset+at+i+1:0)));
}
function transactions([head,...body]){
  if (!head) return [];
  if(head.length>256)throw Error('請先移除額外欄位，保留帳單明細再匯入。');
  const profile=layoutOf(head);
  const wallet=head.some(x=>/交易对方|交易對方/.test(x)) && head.some(x=>/收[\/／]支|付款方式|当前状态/.test(x));
  const status=head.findIndex(x=>/当前状态|目前狀態|交易狀態|交易状态|訂單狀態|订单状态|^status$|^state$|取引ステータス|支付状态|發票狀態/i.test(x));
  const {type:direction,origin,reference,title,cat}=mapFields(head);
  const refundOf=r=>/退[款費费貨货]|refund|reversal|返金/i.test([r[direction],r[title],r[cat]].join(' '))&&!/^(支出|out|debit|DR)$/i.test(r[direction]||'');
  const cancelled=r=>/关闭|關閉|失败|失敗|撤销|撤銷|未支付|取消|待付款|作廢|無效|未完成|失効|キャンセル|failed|void|pending|cancel|declined|rejected|reverted/i.test(r[status]||'');
  const neutral=r=>direction>=0 && wallet && /不[计計]收支|中性|^\/?$/.test(r[direction]);
  // 同檔明列退款與原單號時，保留標為已退款的原消費，避免只算退款。
  const originals=new Set(body.filter(r=>r[origin]&&refundOf(r)&&!cancelled(r)&&!neutral(r)).map(r=>r[origin]));
  const out=[head]; let skipped=0;
  if(profile)Object.defineProperty(out,'profile',{value:profile});
  if (wallet && !head.some(x=>/幣別|币种|currency/i.test(x))) out[0]=[...head,'幣別'];
  for (const row of body) {
    if(row.every(x=>!x)||head.every((h,i)=>h===row[i]))continue;
    const reversed=/已全[额額部]退款|已退款|^refunded$/i.test(row[status]||'');
    if(cancelled(row)||neutral(row)||(reversed&&!refundOf(row)&&!originals.has(row[reference]))){skipped++;continue;}
    if (out[0].length>head.length) row[head.length]='CNY';
    out.push(row);
  }
  if(skipped)Object.defineProperty(out,'skipped',{value:skipped});
  return out;
}
export {pdfTable} from './pdf-table.mjs';
// 只接受完全相同的欄名。空白或重複時，無法可靠判斷哪一欄才是原幣或扣款。
function columnOrder(first,head){
  if(first.length===head.length&&first.every((name,i)=>name===head[i]))return null;
  const index=new Map(head.map((name,i)=>[name,i]));
  if(index.size!==head.length||new Set(first).size!==first.length||index.has('')||first.includes(''))
    throw Error('欄位名稱空白或重複，請分開匯入。');
  if(first.length!==head.length||first.some(name=>!index.has(name)))
    throw Error('欄位名稱不同，請取消選取或分開匯入。');
  return first.map(name=>index.get(name));
}

// 先核對全部工作表，經確認才重新排列交易。沿用原始列號，不能改到下次重選時的快取。
// 合併後才處理狀態和退款，以免漏掉跨月份的原單。
export function combineStatements(pages,{align=false}={}){
  let first;
  const aligned=[];
  const parts=pages.map((page,index)=>{
    const rows=page.read(values=>values);
    const at=rows.slice(0,100).findIndex(header);
    if(at<0)throw Error('合併前請確認每張表都有日期和金額欄位。');
    const head=rows[at].map(clean);
    first??=head;
    const order=columnOrder(first,head);
    if(order)aligned.push({index,order,columns:rows.excelColumns});
    return {rows,at,order};
  });
  if(!first)return [];
  if(aligned.length&&!align)throw Object.assign(Error('欄位順序不同，但欄名一致。'),{canAlign:true});
  const combined=[first];
  for(const {rows,at,order} of parts){
    for(let i=at+1;i<rows.length;i++)combined.push(readRow(rows[i],order,combined.length+1));
  }
  const result=transactions(combined);
  if(aligned.length)Object.defineProperty(result,'alignment',{value:{target:parts[0].rows.excelColumns,aligned}});
  return result;
}
export async function statement(file,{choose}={}) {
  if (file.size>25000000) throw new Error('附件超過 25 MB，請先分段。');
  if (/\.pdf$/i.test(file.name)) {
    const {readBillPDF}=await import('./pdf-lines.mjs');
    const {billTable}=await import('./pdf-table.mjs');
    return billTable(await readBillPDF(file));
  }
  const data=new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) {
    const {workbookPages}=await import('./workbook.mjs');
    const pages=workbookPages(data,table);
    if(pages.length===1)return pages[0].read();
    if(choose)return choose(pages,combineStatements);
    // 沒有互動畫面的呼叫者只能自動使用唯一可辨識的帳單。
    let matched;
    for(const page of pages){
      const rows=page.read();
      if(!rows[0]||!header(rows[0]))continue;
      if(matched)throw Error('有多張交易工作表，請選擇要匯入的工作表。');
      matched=rows;
    }
    if(!matched)throw Error('請選擇要匯入的工作表。');
    return matched;
  }
  const enc=data[0]===255&&data[1]===254?'utf-16le':data[0]===254&&data[1]===255?'utf-16be':'utf-8';
  let text=new TextDecoder(enc).decode(data);
  if(/\.(?:ndjson|jsonl)$/i.test(file.name)){
    const items=text.split(/\r?\n/).filter(x=>x.trim());
    if(items.length>50000)throw Error('請分成數份交易檔案再匯入。');
    return table(jsonRows('['+items.join(',')+']'));
  }
  if (/\.json$/i.test(file.name)) return table(jsonRows(text));
  if (text.includes('\uFFFD')) {
    for (const encoding of ['gb18030','big5','shift_jis','euc-kr','windows-1252']) {
      const candidate=new TextDecoder(encoding).decode(data);
      if (/交易时间|支付宝|微信|交易日期|金額|日付|取引日|거래일시|Buchungstag|Libellé|Descrição|Bokföringsdag/.test(candidate)&&!candidate.includes('\uFFFD')) {text=candidate;break;}
    }
  }
  const parsed=bankFile(file.name,text);
  if(parsed)return parsed;
  const lines=text.split(/\r?\n/), first=lines.slice(0,100).findIndex(l=>header(l.split(/[,;\t]/)));
  return table(parseDelimited(first>0?lines.slice(first).join('\n'):text).rows,Math.max(0,first));
}
export function separate(entries,existing,categoryTitles) {
  const signature=e=>JSON.stringify([e.bookId||'',e.date,e.type,!!e.refundOf,Number(e.amount),e.currency,e.account||'',e.to||'',e.targetCur||'',e.targetAmount||0,clean(e.title).replace(/^'(?=[=+@-])/,'').toLowerCase(),clean(e.shop)]);
  const reference=e=>e.reference&&JSON.stringify([e.bookId||'',e.currency,e.reference,e.type,!!e.refundOf]);
  const keys=new Map(),refs=new Set(),fresh=[],repeats=[],converted=postingIndex(existing);
  const register=e=>{
    const k=signature(e),ref=reference(e);
    if(ref)refs.add(ref);
    // 兩筆都有明確且不同的交易編號時，視為不同筆購買。
    keys.set(k,!ref||keys.get(k)==='unsigned'?'unsigned':'signed');
  };
  existing.forEach(e=>{
    register(e);
    // 舊匯入批次可能只存了分類。保留空名稱的比對，同時識別原來的同名欄位。
    const title=categoryTitles&&!e.title&&e.category&&e.batchId&&categoryTitles.get(e.type+'|'+e.category);
    if(title)register({...e,title});
  });
  for(const item of entries){
    const key=signature(item);
    (converted(item)?.length!==0||refs.has(reference(item))||keys.get(key)==='unsigned'||(!item.reference&&keys.has(key))?repeats:fresh).push(item);
    register(item);
  }
  return {fresh,repeats};
}
