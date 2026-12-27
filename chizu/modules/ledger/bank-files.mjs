// 使用者提供的交易檔在本機轉成欄位。忽略帳號、餘額、身分資料和網路連結。
const header=['日期','名稱','金額','幣別','收支','交易編號','備註','分類','原交易編號'];
const normalized=(format,rows,options={})=>{
  if(!rows.length)throw Error(format+' 檔沒有可辨識的交易。請改用匯出的 CSV。');
  return Object.defineProperties([header.slice(),...rows],{
    profile:{value:{label:format,sign:'signed',...options}}
  });
};
const dir=(amount,kind='')=>{
  if(/^(XFER|TRANSFER|轉帳)$/i.test(kind))return '轉帳';
  if(/^(REFUND|REVERSAL)$/i.test(kind))return '退款';
  return /^[-−(]/.test(amount)?'支出':'收入';
};
const compact=s=>s.replace(/[\r\n]+/g,' ').trim().slice(0,500);
const unescape=s=>compact(s).replace(/&(gt|lt|quot|apos|amp);/g,(_,k)=>({gt:'>',lt:'<',quot:'"',apos:"'",amp:'&'})[k]);
const ofxField=(row,name)=>unescape(new RegExp('<'+name+'>\\s*([^<\\r\\n]*)','i').exec(row)?.[1]||'');
export function ofx(text){
  if(/<!ENTITY/i.test(text))throw Error('不支援含自訂實體的帳單。');
  const rows=[];
  for(const section of text.split(/<(?:CCSTMTRS|STMTRS)>/i)){
    const cur=ofxField(section,'CURDEF');
    for(const block of section.split(/<STMTTRN>/i).slice(1)){
      const raw=block.split(/<\/(?:STMTTRN|BANKTRANLIST)>/i,1)[0];
      const field=k=>ofxField(raw,k), date=field('DTPOSTED'), amount=field('TRNAMT');
      // 有更正或撤回時不應把調整直接當作新收入。讓使用者先核對整份檔案。
      if(field('CORRECTACTION'))throw Error('帳單有更正或撤回交易，請核對最新版本後改用明細 CSV。');
      const d=date.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)?(\d\d)?.*$/,(_,y,m,d,h,t)=>y+'-'+m+'-'+d+(h&&t?' '+h+':'+t:''));
      rows.push([d,field('NAME')||field('PAYEE')||field('MEMO'),amount,cur,dir(amount,field('TRNTYPE')),field('FITID'),field('MEMO'),'','']);
    }
  }
  return normalized('OFX / QFX',rows);
}
export function qif(text){
  const rows=[];let type='',entry={};
  for(const raw of text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)){
    if(raw.startsWith('!')){type=raw.slice(1).trim();entry={};continue;}
    if(!/^Type:(Bank|CCard|Cash|Oth [AL])$/i.test(type)||!raw)continue;
    if(raw[0]!=='^'){entry[raw[0]]=raw.slice(1).trim();continue;}
    const {D='',P='',M='',T='',U='',L=''}=entry;
    const amount=T||U;
    // 金額只取整筆。S／$ 是品項拆分，N 多為支票或操作代號，不能當作唯一交易編號。
    if(D||amount){
      const date=D.replace(/ +/g,'').replace(/^(\d{1,2})[./-](\d{1,2})['’](\d\d)$/,'$1/$2/20$3');
      rows.push([date,P||M,amount,'',L.startsWith('[')?'轉帳':dir(amount),'',M,L,'']);
    }
    entry={};
  }
  return normalized('QIF',rows,{order:'mdy'});
}
export function mt940(text){
  const rows=[];
  let cur='',last=null;
  for (const raw of text.split(/\r\n?|\n/)){
    const line=raw.trim();
    if(/^:20:/.test(line)){cur='';last=null;continue;}
    if(/^:60[FM]:/.test(line)){
      cur=/^:60[FM]:[CD]\d{6}([A-Z]{3})/.exec(line)?.[1]||'';
      continue;
    }
    if(/^:61:/.test(line)){
      const m=/^:61:(\d{6})(?:\d{4})?(R?[CD])[A-Z]?(\d+(?:,\d*)?)([A-Z][A-Z0-9]{3})(.*)$/.exec(line);
      if(!m||!cur)throw Error('有無法識別的 MT940 明細或缺少幣別。請改用交易 CSV 核對。');
      const [,d,code,amount,type,ref]=m;
      const date=(+d.slice(0,2)>79?'19':'20')+d;
      const id=ref.split('//').at(-1).trim();
      last=[date,type,amount.replace(/,$/,'').replace(',','.'),cur,code==='RD'?'退款':code==='C'?'收入':'支出',
        /^(NONREF|NOTPROVIDED|N\/A|)$/i.test(id)?'':id,'','',''];
      rows.push(last);
    }else if(/^:86:/.test(line)&&last){
      last[1]=compact(line.slice(4));last=null;
    }
  }
  return normalized('MT940',rows);
}
// ISO 20022 使用帳戶幣別入帳金額。批量入帳不把子項與總數同時列入。
export function camt(text){
  if(!globalThis.DOMParser||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('無法讀取這份 XML，請改用 CSV。');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  const nodes=(el,k)=>Array.from(el?.getElementsByTagNameNS('*',k)||[]);
  const first=(el,k)=>nodes(el,k)[0], field=(el,k)=>compact(first(el,k)?.textContent||'');
  if(nodes(xml,'parsererror').length||!['BkToCstmrAcctRpt','BkToCstmrStmt','BkToCstmrDbtCdtNtfctn'].some(k=>first(xml,k)))
    throw Error('請選擇 camt.052、053 或 054 的交易明細。');
  const rows=[];let skipped=0;
  for(const entry of nodes(xml,'Ntry')){
    const child=k=>Array.from(entry.children).find(x=>x.localName===k);
    const status=compact(child('Sts')?.textContent||'');
    if(status&&status!=='BOOK'){skipped++;continue;}
    const a=child('Amt'),date=child('BookgDt')||child('ValDt'),credit=child('CdtDbtInd')?.textContent?.trim();
    const d=field(date,'Dt')||field(date,'DtTm'),cur=a?.getAttribute('Ccy')||'';
    if(!['DBIT','CRDT'].includes(credit)||!cur)throw Error('帳單缺少收支方向或幣別。請改用 CSV。');
    const reversal=/^(?:true|1)$/i.test(field(entry,'RvslInd')),pay=credit==='DBIT',split=nodes(entry,'TxDtls').length;
    const party=first(entry,pay?'Cdtr':'Dbtr'),note=split>1?'彙總入帳 '+split+' 筆':field(entry,'Ustrd')||field(entry,'AddtlNtryInf');
    const id=field(entry,'NtryRef')||field(entry,'AcctSvcrRef');
    rows.push([d,(split<=1&&field(party,'Nm'))||note,compact(a.textContent),cur,pay?'支出':reversal?'退款':'收入',
      /^NOTPROVIDED$/i.test(id)?'':id,note,'','']);
  }
  const table=normalized('ISO 20022 · camt',rows);
  Object.defineProperty(table,'skipped',{value:skipped});
  return table;
}
export function bankFile(name,text){
  if(/\.(?:qfx|ofx)$/i.test(name)||/^\s*<\?xml[^>]*>\s*<OFX>/i.test(text))return ofx(text);
  if(/\.qif$/i.test(name))return qif(text);
  if(/\.(?:mt940|sta)$/i.test(name))return mt940(text);
  if(/\.xml$/i.test(name))return camt(text);
  return null;
}
