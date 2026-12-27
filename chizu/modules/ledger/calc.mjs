import {currencyIndex,digits,resolveCurrency} from './currencies.mjs';
// 記帳用的小算式：只有加減乘除，先乘除後加減。算到一半（最後是運算符號）就先算前面的。
export const OPS = '+−×÷';
const norm = (s) => String(s || '').replace(/[,\s$]/g, '').replace(/[-–—]/g, '−').replace(/[*xX]/g, '×').replace(/\//g, '÷').replace(/＋/g, '+').replace(/[０-９]/g, (d) => '０１２３４５６７８９'.indexOf(d)).replace(/．/g, '.');
export const tidy = (s) => norm(s).replace(/[^\d.+−×÷]/g, '').replace(/^[+×÷]+/, '');
// 空白代表採用參考匯率。負號、單位、指數及多個小數點不能像計算機那樣略去。
export function parseRate(input){
  const text=String(input??'').normalize('NFKC').trim();
  if(!text)return null;
  return /^(?:\d+\.?\d*|\.\d+)$/.test(text)&&+text>0&&+text<=1e9?+text:NaN;
}
// 按鍵與手動輸入共用十進位算式。先分開乘除的項，最後一次才依該幣別四捨五入。
// 限制算式長度，避免貼上長文時做過大的整數運算。
function decimal(text,precision){
  if(!text||text.length>240||!Number.isInteger(precision)||precision<0||precision>6)return null;
  const numbers=text.split(/[+−×÷]/),ops=text.match(/[+−×÷]/g)||[];
  if(text.startsWith('−'))numbers[0]='0';
  let sum=0n,scale=1n,term=0n,unit=1n;
  for(let i=0;i<numbers.length;i++){
    if(!/^(?:\d+\.?\d*|\.\d+)$/.test(numbers[i]))return null;
    const [whole,frac='']=numbers[i].split('.');
    const value=BigInt(whole+frac),base=10n**BigInt(frac.length),op=ops[i-1];
    if(op==='×'){term*=value;unit*=base;}
    else if(op==='÷'){
      if(!value)return null;
      term*=base;unit*=value;
    }else{
      sum=sum*unit+term*scale;scale*=unit;
      term=op==='−'?-value:value;unit=base;
    }
  }
  sum=sum*unit+term*scale;scale*=unit;
  const factor=10n**BigInt(precision);
  const cents=Number(((sum<0n?-sum:sum)*factor+scale/2n)/scale);
  if(!Number.isSafeInteger(cents))return null;
  return (sum<0n&&cents?-cents:cents)/Number(factor);
}
export function solve(s,precision=2){
  return decimal(tidy(s).replace(/[+−×÷.]+$/,''),precision);
}
/** 按一個鍵。連按兩個符號換成後面那個；同一個數字只有一個小數點 */
export function press(s, k, precision=2) {
  if (k === 'back') return s.slice(0, -1); if (OPS.includes(k)) return !s ? s : OPS.includes(s.at(-1)) ? s.slice(0, -1) + k : s + k; const cur = s.split(/[+−×÷]/).at(-1);
  if (k === '.') return cur.includes('.') ? s : s + (cur ? '.' : '0.'); if (k === '00' && !cur) return s; if (cur === '0') return s.slice(0, -1) + k; if(cur.length>=12)return s;
  if(cur.includes('.'))return s+k.slice(0,Math.max(0,precision-cur.split('.')[1].length));
  return s + k;
}
export const pretty = (s) => s.replace(/\d+(?=\.|$|[+−×÷])/g, (n, i) => (s[i - 1] === '.' ? n : (+n).toLocaleString('en-US'))).replace(/([+−×÷])/g, ' $1 ').trim();

// 盤點和期初餘額允許負數及完整算式。不能沿用逐鍵輸入的容錯，把減號或打錯的符號吃掉。
const symbols=new Map([...currencyIndex.values()].map(x=>[x.sign.trim(),x.id]));
function sameMoney(mark,currency){
  if(!mark)return true;
  if(mark==='¥')return !currency||currency==='CNY'||currency==='JPY';
  if(mark==='$')return !currency||!!currencyIndex.get(currency)?.sign.includes('$');
  const unit=resolveCurrency(mark)||symbols.get(mark);
  return !!unit&&(!currency||unit===currency);
}
export function balanceInput(input,precision=2,currency){
  const s=String(input??'').normalize('NFKC').trim();
  if(!s)return null;
  if(s.length>120||/\d\s+\d/.test(s))return NaN;
  const raw=s.replace(/[−–—]/g,'-').toUpperCase();
  const [,left,mark,right,expr]=raw.match(/^([+-]?)\s*([A-Z]{1,3}[$¥]?|[$¥€£₩฿₫])?\s*([+-]?)\s*(.*)$/)||[];
  // 例如 0x30 可能來自其他進位的資料，不能靜默解讀成 0 × 30。
  if(!expr||left&&right||!sameMoney(mark,currency)||/(?:^|[+\-*/×÷]\s*)0X/.test(expr))return NaN;
  const value=expr.replace(/\s+/g,'').replace(/-/g,'−').replace(/[X*]/g,'×').replace(/\//g,'÷');
  const parts=value.split(/[+−×÷]/);
  for(const part of parts){
    if(!/^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)$/.test(part))return NaN;
    const n=+(part.replaceAll(',',''));
    if(!Number.isFinite(n)||n>1e12)return NaN;
    if(parts.length===1&&/[1-9]/.test((part.split('.')[1]||'').slice(precision)))return NaN;
  }
  const n=decimal(((left||right)==='-'?'−':'')+value.replaceAll(',',''),precision);
  return n!=null&&Math.abs(n)<=1e12?n:NaN;
}
export const moneyValue=(input,currency)=>balanceInput(input,digits(currency),currency);
