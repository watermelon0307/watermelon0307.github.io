import {dateIn,numIn} from './columns.mjs';
import {scrubBankText} from './bank-model.mjs';
import {resolveCurrency} from './currencies.mjs';

const norm=s=>String(s??'').normalize('NFKC').replace(/[−－]/g,'-').replace(/\s+/g,' ').trim();
const dateStart=/^(?:\d{4}|\d{3}|民國\d{2,3})[-年./]\d{1,2}[-月./]\d{1,2}日?(?!\d)|^\d{8}(?!\d)/;
const timeStart=/^([01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?/;
const looksDated=/^(?:民國)?(?:\d{1,4}[-年./]\d{1,2}[-月./]|\d{8}\b|\d{1,2}[./-]\d{1,2}\s)/;
const totals=/^(?:(?:期初|期末|上期|本期|前期|前頁|本日|今日|當日|结转|結轉|上日|累計|累计)?(?:帳戶|账户)?(?:餘額|余额|結存|结存|結餘|结余|小計|小计|合計|合计|總計|总计)|承前頁|承上頁|(?:opening|closing|previous|running|available|ending|beginning)\s*balance|balance(?:\s+(?:brought|carried)\s+forward)?|sub\s*total|total)(?:$|\s|[(:])/i;
const moneyToken=/^([+-])?\s*(NT\$|CN¥|HK\$|US\$|[A-Z]{3}|[¥$€£₩])?\s*([+-])?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,4})?\s*(元|圓|[A-Z]{3})?\s*(-)?$/i;
const direction=/^(收入|支出|入帳|存入|支取|提款|付款|收款|借|貸|贷|扣款|存款|轉入|轉出|退款|退費|返金|credit|debit|in|out|CR|DR|refund)$/i;
const debit=/^(支出|支取|提款|付款|借|扣款|轉出|debit|out|DR)$/i;
export const reasons={date:'日期缺少年份或無效',title:'沒有清楚的交易名稱',balance:'餘額或合計列',
  columns:'欄位位置不明',many:'有多個金額',amount:'金額無法判斷',side:'收支方向不明',currency:'幣別無法辨認'};

const currencyFor=s=>/^CN¥$/i.test(s)?'CNY':resolveCurrency(s);
const blank=s=>!s||/^[-—–]+$/.test(s);
function money(raw){
  let s=norm(raw);
  if(blank(s))return null;
  const paren=s.startsWith('(')&&s.endsWith(')');
  if(paren)s=s.slice(1,-1);
  const a=moneyToken.exec(s);
  if(!a||(a[1]&&a[3])||(a[7]&&(a[1]||a[3]))||paren&&(a[1]||a[3]||a[7]))return null;
  const unit=a[2]||(!['元','圓'].includes(a[6])&&a[6])||'';
  // $ 與 ¥ 可能對應多種幣別，交回既有帳戶幣別選單，不推定是哪一國。
  const currency=unit&&!['$','¥'].includes(unit)?currencyFor(unit):'';
  if(a[2]&&a[6]&&!['元','圓'].includes(a[6])&&currency!==resolveCurrency(a[6]))return null;
  if(unit&&!['$','¥'].includes(unit)&&!currency)return null;
  const sign=paren||a[7]?'-':a[1]||a[3]||'';
  const amount=sign+a[4]+(a[5]||'');
  const n=numIn(amount);
  return n!=null&&Math.abs(n)<=1e12&&a[4].replace(/,/g,'').length<12?{amount,currency,sign}:null;
}
const headings={
  date:/^(?:交易|消费|消費|交易發生|付款|記帳|记账|入帳|入账|起息|帳務)?(?:日期|时间|時間|日)$|^(?:(?:transaction|booking|post(?:ed|ing)?|value) ?)?date$|^取引日$/i,
  title:/^(?:交易|對方|对方|商家|商戶|商户|消費|消费|特店)?(?:名稱|名称|內容|内容|類型|类型|說明|说明|摘要|商家|商戶|商户|明細|明细|項目|项目|對方|对方|備註|备注|用途)$|^(?:merchant|description|narrative|details|transactiondetails|particulars|payee|摘要欄)$/i,
  balance:/餘額|余额|結存|结存|balance|残高/i,
  debit:/^(?:支出|支取|提出|取款|提款|借方|支払|付款|扣款)(?:金額|金额|額|额)?$|^(?:debits?|withdrawals?|paidout|moneyout)(?:amount)?$/i,
  credit:/^(?:收入|存入|存款|貸方|贷方|預入|收款)(?:金額|金额|額|额)?$|^(?:credits?|deposits?|paidin|moneyin)(?:amount)?$/i,
  type:/^(?:收\/?支|借\/?貸|借\/?贷|方向|類別|类别|收支類型|收支类型|type|cr\/?dr|dr\/?cr)$/i,
  currency:/^(?:幣別|币别|幣種|币种|currency|ccy|通貨)$/i,
  amount:/金額|金额|^(?:(?:transaction|local|original|net)?amount|value|金額欄)$/i
};
function column(cell){
  // 有些銀行只在「帳款金額（USD）」標示幣別。單一 $ 或 ¥ 仍沿用使用者所選幣別。
  const label=norm(cell.text);
  const suffix=/(?:\(([^()]*)\)|\[([^\[\]]*)\]|\s+([^\s()[\]]+))$/.exec(label);
  const unit=suffix&&(suffix[1]||suffix[2]||suffix[3]);
  const code=unit&&currencyFor(unit.trim());
  const key=(suffix&&(code||!suffix[3])?label.slice(0,suffix.index):label).replace(/[\s:]/g,'');
  const role=Object.keys(headings).find(k=>headings[k].test(key))||'other';
  const invalid=unit&&!code&&!suffix[3]&&/^[a-z]{3}$/i.test(unit.trim());
  return {...cell,role,code,invalid};
}
function layout(cells){
  if(cells.length<2||looksDated.test(cells[0].text))return null;
  if(cells.length>64)return {unsupported:true};
  const cols=cells.map(column);
  const has=k=>cols.some(c=>c.role===k);
  if(!has('date')||!['amount','credit','debit','balance'].some(has))return null;
  const duplicate=k=>cols.filter(c=>c.role===k).length>1;
  const unsupported=['amount','credit','debit','currency'].some(duplicate)||
    (has('amount')&&(has('credit')||has('debit')))||!has('amount')&&!has('credit')&&!has('debit');
  // 有交易日及入帳日時優先使用交易日。
  const date=cols.find(c=>c.role==='date'&&/交易|消費|消费|transaction/i.test(c.text))||cols.find(c=>c.role==='date');
  for(const c of cols)if(c.role==='date'&&c!==date)c.role='other';
  const values=cols.filter(c=>['amount','debit','credit'].includes(c.role));
  const codes=new Set(values.map(c=>c.code).filter(Boolean));
  return {cols,unsupported,code:codes.values().next().value,conflict:codes.size>1||values.some(c=>c.invalid)};
}

function entry(date,title,amount,kind,code=''){
  if(/^\d{8} /.test(date))date=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6);
  if(!dateIn(date))return 'date';
  title=norm(title);
  if(!title)return 'title';
  if(totals.test(title))return 'balance';
  if(!amount||!numIn(amount.amount))return 'amount';
  const cur=code?currencyFor(code):amount.currency;
  if(code&&(!cur||amount.currency&&amount.currency!==cur))return 'currency';
  if(kind&&!direction.test(kind))return 'side';
  const refund=/退款|退費|退货|退貨|返金|refund|reversal/i.test(title+' '+kind);
  const moved=/^(?:本人轉帳|本人转账|帳戶間轉帳|账户间转账|自有帳戶轉|自有账户转|信用卡繳款|信用卡還款|信用卡还款|internal transfer\b|card payment\b)/i.test(title);
  if(moved)kind=(kind?!debit.test(kind):amount.sign==='+')?'轉帳轉入':'轉帳轉出';
  else if(!kind)kind=refund?'退款':amount.sign==='+'?'收入':'支出';
  else if(!/^(CR|DR)$/i.test(kind))kind=debit.test(kind)?'支出':refund?'退款':'收入';
  return [date,scrubBankText(title),amount.amount,kind,cur||''];
}
function columnRow(cells,schema){
  if(schema.unsupported||cells.length<2||cells.length>128)return 'columns';
  if(schema.conflict)return 'currency';
  const columns=schema.cols;
  const parts={};
  for(const cell of cells){
    // 金額常靠右對齊。以欄名的中心至整段文字的最短距離比對，避免欄位空白時位移。
    const values=columns.map(col=>{
      const center=(col.x+col.end)/2;
      return {col,d:Math.max(0,cell.x-center,center-cell.end)};
    }).sort((a,b)=>a.d-b.d);
    let use=values[0].col;
    if(values[0].d===values[1].d){
      if(money(cell.text))return 'columns';
      use=columns.reduce((a,c)=>Math.abs(c.x-cell.x)<Math.abs(a.x-cell.x)?c:a);
    }
    const key=use.role;
    (parts[key]??=[]).push(cell.text);
  }
  const get=k=>(parts[k]||[]).join(' ').trim();
  const date=get('date'),match=dateStart.exec(date);
  if(!match||!dateIn(match[0]))return 'date';
  const exact=date.slice(match[0].length).trim().match(timeStart);
  const title=get('title');
  const side=get('type');
  let amount,kind=side;
  if(columns.some(c=>c.role==='amount'))amount=money(get('amount'));
  else{
    const a=money(get('debit')),b=money(get('credit'));
    if((!a&&!blank(get('debit')))||(!b&&!blank(get('credit'))))return 'amount';
    if(a&&b&&numIn(a.amount)&&numIn(b.amount))return 'many';
    const out=a&&numIn(a.amount);
    if(side&&(!direction.test(side)||debit.test(side)!==!!out))return 'side';
    kind=out?'支出':'收入';amount=out?a:b;
  }
  if(!amount&&get('balance'))return 'columns';
  if(!blank(get('balance'))&&!money(get('balance')))return 'columns';
  const code=get('currency');
  if(code&&schema.code&&currencyFor(code)!==schema.code)return 'currency';
  return entry(match[0]+(exact?' '+exact[0]:''),title,amount,kind,code||schema.code);
}

// 無欄名的純文字只有「日期、說明、一個金額、可選的方向」才可靠。
function flatRow(line){
  const m=dateStart.exec(line);
  if(!m)return 'date';
  const rest=line.slice(m[0].length).trim(),time=timeStart.exec(rest);
  const tokens=rest.slice(time?.[0].length||0).trim().split(/\s+/);
  const kind=direction.test(tokens.at(-1))?tokens.pop():'';
  let amount=tokens.pop();
  if(/^(?:元|圓|[a-z]{3})$/i.test(amount)&&money(tokens.at(-1)))amount=tokens.pop()+amount;
  if(/^(?:[+-]|CN¥|[¥$€£₩])$/i.test(tokens.at(-1))||resolveCurrency(tokens.at(-1)))amount=tokens.pop()+amount;
  if(tokens.some(t=>money(t)))return 'many';
  return entry(m[0]+(time?' '+time[0]:''),tokens.join(' '),money(amount),kind);
}

export function readRows(lines,page=1,previous=null){
  const rows=[],problems=[];
  let schema=previous,dates=0;
  for(let i=0;i<lines.length;i++){
    const cells=lines[i];
    if(!cells.length)continue;
    const line=cells.map(c=>c.text).join(' ');
    if(!looksDated.test(line)&&!(schema&&cells.some(c=>looksDated.test(c.text)))){
      const header=layout(cells);
      if(header)schema=header;
      else if(/日期|date|時間/i.test(line)&&/餘額|余额|balance/i.test(line))schema={unsupported:true};
      continue;
    }
    dates++;
    const row=schema?columnRow(cells,schema):flatRow(line);
    if(Array.isArray(row))rows.push(row);
    else problems.push({line:i+1,reason:row});
  }
  return {page,rows,problems,dates,schema,empty:!lines.length};
}

export function billTable(pages){
  const data=pages.flatMap(p=>p.rows),currency=data.some(r=>r[4]);
  const head=['日期','名稱','金額','收支'];
  if(currency)head.push('幣別');
  const rows=[head,...data.map(r=>r.slice(0,head.length))];
  Object.defineProperty(rows,'skipped',{value:pages.reduce((n,p)=>n+p.problems.length,0)});
  return rows;
}

export function pdfTable(text){
  const lines=text.split(/\r?\n/).map(norm).filter(Boolean).map(text=>[{text}]);
  return billTable([readRows(lines)]);
}
