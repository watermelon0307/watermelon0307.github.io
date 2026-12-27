import * as L from './data.mjs';

// 主幣別在大數字旁寫一次。外幣仍保留識別，例如人民幣和日圓同為 ¥。
export const shortSign=c=>({CNY:'¥',TWD:'$',USD:'$',HKD:'$',SGD:'$',CAD:'$',AUD:'$'})[c]??(L.curOf(c).sign===c+' '?'':L.curOf(c).sign);
export function homePrice(n,c=L.base(),hide=false,tagged=false){
  c=c||L.base();
  const sign=L.curOf(c).sign, base=L.base();
  const short=tagged||c===base?shortSign(c):sign===shortSign(base)?c+' ':sign;
  return L.displayMoney(n,c,short,hide);
}

// 交換預覽以檔案的帳本為準，不用收件人的主幣別。幣別代碼已標在標題。
export const bookPrice=(n,c,main)=>L.displayMoney(n,c,c===main?shortSign(c):c+' ');
