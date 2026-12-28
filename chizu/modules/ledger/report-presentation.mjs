// 只接報表公開的欄名與儲存格。金額與幣別同行，沒有共同單位就不製作排名圖。
import {design,themeOf,pageCanvas,box,label,kicker,wrapLines,lineSize,paginate,maxPages} from '../../fmt/deck.mjs';

function tableValue(v,percentage=false){
  if(v==null||v==='')return '—';
  return typeof v==='number'?v.toLocaleString('zh-TW',{maximumFractionDigits:percentage?1:6}):String(v).replace(/\s+/g,' ');
}
function heading(p,title,sub){
  const page=pageCanvas(p);
  kicker(page,p,'CHEESE MONEY');
  label(page,title,75,94,1120,Math.max(22,lineSize(title,1120,41)),p.ink,{bold:true,title:true});
  label(page,sub,76,154,1128,Math.max(15,lineSize(sub,1120,21)),p.muted);
  return page;
}
function ranking(t,p,bar){
  if(!Number.isInteger(bar)||!t.columns[bar+1]||new Set(t.rows.map(r=>r.at(-1))).size!==1)return;
  const i=bar+1;
  const items=t.rows.filter(r=>typeof r[i]==='number'&&r[i]>0).sort((a,b)=>b[i]-a[i]).slice(0,6);
  if(items.length<2)return;
  const percentage=t.columns[i].endsWith(' (%)');
  const rows=items.map(r=>[tableValue(r[0]),r[i],tableValue(r[i],percentage)]);
  if(rows.some(([n,,v])=>lineSize(n,338)<16||lineSize(v,204)<16))return;
  const title=percentage?t.columns[i]:t.columns[i]+' · '+items[0].at(-1);
  // 與報表庫的長條一致。百分比至少畫到 100%，超過時按最高值延伸。
  const max=percentage?Math.max(100,items[0][i]):items[0][i];
  const scale=percentage?'   /   0–'+tableValue(max,true)+'%':'';
  const page=heading(p,title,t.range+'   /   正值前 '+rows.length+' 項'+scale);
  const step=Math.min(104,438/rows.length);
  const top=432-step*(rows.length-1)/2;
  rows.forEach(([name,v,amount],index)=>{
    const y=top+step*index;
    label(page,name,76,y-18,338,lineSize(name,338,25),p.ink);
    box(page,431,y-11,543,22,p.tint);
    box(page,431,y-11,Math.max(1,543*(v/max)),22,index?p.mid:p.accent);
    label(page,amount,1000,y-18,204,lineSize(amount,204,25),p.ink,{bold:true,align:'right'});
  });
  return page;
}
function columns(t,unit){
  const sets=[];
  const last=t.columns.length-1;
  // 太寬的表分組，名稱和幣別固定在兩側。
  for(let start=1;start<last;start+=4){
    const cells=[0];
    for(let i=start;i<Math.min(start+4,last);i++)cells.push(i);
    const widths=[320,...cells.slice(1).map(()=>(unit?808:688)/(cells.length-1))];
    if(!unit){cells.push(last);widths.push(120);}
    let x=76;
    sets.push(cells.map((i,j)=>{
      const col={i,x,w:widths[j],percentage:t.columns[i].endsWith(' (%)')};
      x+=col.w;return col;
    }));
  }
  return sets;
}
function tableRow(row,cols,header=false){
  const cells=cols.map(({i,x,w,percentage})=>{
    const value=tableValue(row[i],percentage);
    const min=header?17:16;
    const size=Math.max(min,lineSize(value,w-26,header?20:23));
    return {x:x+13,w:w-26,size,lines:wrapLines(value,w-26,size)};
  });
  return {cells,h:Math.max(header?54:56,...cells.map(c=>Math.ceil(c.lines.length*c.size*1.42)+18))};
}
function drawRow(page,p,{cells,h},y,fill,header){
  if(fill)box(page,76,y,1128,h,fill);
  cells.forEach((cell,col)=>{
    const {lines,x,w,size}=cell;
    const start=y+(h-lines.length*size*1.42)/2;
    label(page,lines.join('\n'),x,start,w,size,header?p.muted:p.ink,
      {lineHeight:size*1.42,h:Math.ceil(lines.length*size*1.42),align:col?'right':'left',bold:header||!col});
  });
  box(page,76,y+h-1,1128,1,p.line);
}

export function reportPresentation(t,bar,theme='cheese'){
  const p=themeOf(theme);
  if(!t.rows.length)throw Error('沒有符合條件的紀錄。');
  const tooLong=()=>{throw Error('報表太長，請縮短期間或改用 Excel。');};
  if(t.rows.length>1600)tooLong();
  const cover=design([{title:t.title,layout:'cover',body:[t.range,t.description,t.warning].filter(Boolean).join('\n')}],
    {theme,brand:'CHEESE MONEY',withNumbers:false});
  // 封面的總頁數要等統計每張表的列高之後才能決定。
  const chart=ranking(t,p,bar);
  const pages=chart?[...cover,chart]:cover;
  const unit=t.rows.every(row=>row.at(-1)===t.rows[0].at(-1))?t.rows[0].at(-1):'';
  const sets=columns(t,unit);
  for(const [group,cols] of sets.entries()){
    const subtitle=t.range+(unit?'   /   '+unit:'')+(sets.length>1?'   /   欄位 '+(group+1)+' / '+sets.length:'');
    const head=tableRow(t.columns,cols,true);
    const groups=[];
    let available=0;
    for(const row of t.rows){
      const item=tableRow(row,cols);
      if(204+head.h+item.h>670)tooLong();
      if(available<item.h){
        if(pages.length+groups.length>=maxPages)tooLong();
        groups.push([]);available=670-204-head.h;
      }
      groups.at(-1).push(item);
      available-=item.h;
    }
    // 最後一頁只有幾列時，將上一頁的末幾列挪過來。只移整列，維持原順序。
    if(groups.length>1){
      const prev=groups.at(-2),last=groups.at(-1);
      while(prev.length>last.length+1&&prev.at(-1).h<=available){
        const row=prev.pop();
        last.unshift(row);available-=row.h;
      }
    }
    for(const groupRows of groups){
      const page=heading(p,t.title,subtitle);pages.push(page);
      drawRow(page,p,head,204,p.tint,true);
      let y=204+head.h;
      groupRows.forEach((item,i)=>{
        drawRow(page,p,item,y,i%2?p.tint:'',false);
        y+=item.h;
      });
    }
  }
  return paginate(pages,p);
}
