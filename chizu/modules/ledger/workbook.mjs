// 只在讀到 xlsx 時載入。保留整份活頁簿供跨表公式計算，但不把各頁轉成 CSV 再讀一次。
import {Book,fromXLSX} from '../../calc/sheet.mjs';
import {scrubBankText} from './bank-model.mjs';

export const safeName=name=>scrubBankText(name).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,80);

function readPage(sheet,usage,name){
  sheet.book.recalc();
  const lines=[],used=new Set();
  // eachCell 依列、欄順序走訪。跳過沒有內容的範圍，避免把遠處的備註展開成一整張空表。
  sheet.eachCell(({row,col,value,raw})=>{
    if((value==null&&raw==null)||sheet.hiddenCols.has(col)||sheet.isHidden(row))return;
    if(lines.at(-1)!==row+1)lines.push(row+1);
    used.add(col);
  });
  if(!usage&&used.size>256)throw Error('欄位超過 256 欄，請先移除多餘的欄位。');
  const cols=[...used].sort((a,b)=>a-b);
  if(usage&&lines.length*cols.length>8000000)throw Error('用量檔過大，請分成每份 8 MB、50,000 列以內。');
  // 整張表已在上方算完，直接取顯示值，保留日期、幣別和前置零。另傳原列號，方便回到 Excel 核對。
  let length=0;
  const rows=lines.map(line=>{
    const row=cols.map(c=>{
      const text=sheet.calculatedText(line-1,c);
      if(usage&&(length+=text.length+1)>8000000)throw Error('用量檔過大，請分成每份 8 MB、50,000 列以內。');
      return text;
    });
    if(!usage)Object.defineProperty(row,'excelSource',{value:name+' 第 '+line+' 列'});
    return row;
  });
  // 對齊欄名時須保留真正的 Excel 欄號，包含略過隱藏欄造成的間隔。
  if(!usage)Object.defineProperty(rows,'excelColumns',{value:cols});
  return {rows,lines,size:lines.length*cols.length};
}

export function workbookPages(bytes,parse,{usage=false}={}){
  const book=new Book(fromXLSX(bytes),{now:new Date().toISOString()});
  const pages=book.sheets.filter(s=>!s.hidden);
  if(!pages.length)throw Error('找不到可見的工作表，請先在 Excel 中顯示要匯入的工作表。');
  // 同一個選單裡增減工作表時重用已格式化的欄位。快取不跨檔案，也不持有大表。
  let room=pages.length>1&&!usage?300000:0;
  return pages.map((sheet,i)=>{
    const name=safeName(sheet.name)||'工作表 '+(i+1);
    let cached;
    return {name,read(convert=parse){
      const data=cached||readPage(sheet,usage,name);
      if(!cached&&data.size<=room){cached=data;room-=data.size;}
      return convert(data.rows,data.lines);
    }};
  });
}
