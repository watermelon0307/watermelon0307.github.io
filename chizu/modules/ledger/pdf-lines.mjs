import {readRows} from './pdf-table.mjs';

// 對照頁面座標，不依賴文字在檔案內的順序。有的帳單先寫完整個日期欄，再寫金額欄。
export function pdfLines(items,view){
  const blocks=[];
  for(const item of items){
    if(!item.str?.trim()||!item.transform)continue;
    const [a,b,,,u,v]=item.transform;
    const [x,y]=view.convertToViewportPoint(u,v),[x2,y2]=view.convertToViewportPoint(u+a,v+b);
    if(!Number.isFinite(x+y+x2+y2)||x2<=x||Math.abs(y2-y)>.2*(x2-x))continue;
    const h=Math.max(1,Math.abs(item.height)||Math.abs(x2-x));
    const s=item.str.normalize('NFKC'),w=Math.max(0,item.width||0);
    // 一個文字段落內的多個空白表示分欄。單一空白仍可能是商家名稱的一部分。
    for(const m of s.matchAll(/\S+(?:[^\S\r\n]\S+)*/g)){
      blocks.push({x:x+w*m.index/s.length,y,end:x+w*(m.index+m[0].length)/s.length,h,text:m[0]});
    }
  }
  blocks.sort((a,b)=>a.y-b.y||a.x-b.x);
  const rows=[];
  for(const cell of blocks){
    const row=rows[rows.length-1];
    if(!row||cell.y-row[0].y>Math.max(1.4,Math.min(row[0].h,cell.h)*.32))rows.push([cell]);
    else row.push(cell);
  }
  return rows.map(list=>{
    const cells=[];
    for(const c of list.sort((a,b)=>a.x-b.x)){
      const prev=cells[cells.length-1];
      if(prev&&c.x<prev.end+.34*Math.min(prev.h,c.h)){
        if(c.text===prev.text&&Math.abs(prev.x-c.x)<.5&&Math.abs(c.end-prev.end)<.5)continue;
        prev.text+=(c.x-prev.end>=.16*c.h?' ':'')+c.text;
        prev.end=Math.max(c.end,prev.end);
      }else cells.push({...c});
    }
    return cells;
  });
}

export async function readBillPDF(file,{signal,progress}={}){
  const {eachPDFPage}=await import('../../connect/pdf-read.mjs');
  const pages=[];
  let previous;
  await eachPDFPage(file,(items,n,count,view)=>{
    const lines=pdfLines(items,view);
    const same=previous&&previous.width===view.width&&previous.height===view.height;
    const {schema,...report}=readRows(lines,n,same?previous.schema:null);
    pages.push(report);
    previous=!report.dates&&!lines.length?null:{schema,width:view.width,height:view.height};
    progress?.(n,count);
  },{signal});
  return pages;
}
