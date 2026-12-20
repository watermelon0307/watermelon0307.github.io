// A five-cell strip is a number with its left / top cell at the high bit.
// Glass only supplies hints. Only committed strips arrive from the group.
export const bit=(row,i)=>(row>>(4-i))&1;
export const number=bits=>bits.reduce((n,x)=>n*2+x,0);
export const five=fn=>Array.from({length:5},(_,i)=>fn(i));
export function lengths(row){
  const out=[];
  for(let i=0;i<5;i++)if(bit(row,i)){
    if(!i||!bit(row,i-1))out.push(1);
    else out[out.length-1]++;
  }
  return out.length?out:[0];
}
export const turnRows=rows=>five(x=>number(five(y=>bit(rows[y],x))));
export const clues=rows=>[...rows,...turnRows(rows)].map(lengths);
const options=new Map();
for(let i=0;i<32;i++){
  const key=lengths(i).join('-');
  if(!options.has(key))options.set(key,[]);
  options.get(key).push(i);
}
const inLine=(line,k)=>line<5?line*5+k:k*5+line-5;
export const validClue=a=>Array.isArray(a)&&a.length>0&&a.length<=3&&
  a.every(x=>Number.isInteger(x)&&x>=0&&x<=5)&&options.has(a.join('-'));
export const empty=()=>Array(25).fill(-1);
export const pixels=rows=>rows.flatMap(row=>five(i=>row<0?-1:bit(row,i)));
export const doneRows=r=>r.filter(x=>x!==-1).length;
export function proposal(values,saved){
  return five(i=>{
    const row=values.slice(i*5,i*5+5);
    return saved[i]!==-1||row.includes(-1)?-1:number(row);
  });
}
// Derive deductions only from the public lengths. Expose the line and
// number of candidates so the hint can explain why a tile is determined.
export function reason(hints,start){
  const values=start.slice(),steps=[];
  let changed;
  do{
    changed=false;
    for(let line=0;line<10;line++){
      const possible=options.get(hints[line].join('-')).filter(row=>{
        for(let k=0;k<5;k++){
          const v=values[inLine(line,k)];
          if(v!==-1&&v!==bit(row,k))return false;
        }
        return true;
      });
      if(!possible.length)return {error:line,values,steps};
      for(let i=0;i<5;i++){
        const at=inLine(line,i),v=bit(possible[0],i);
        if(values[at]!==-1||!possible.every(x=>bit(x,i)===v))continue;
        steps.push({at,line,v,n:possible.length});
        values[at]=v;changed=true;
      }
    }
  }while(changed);
  return {error:-1,values,steps};
}

export const isRow=n=>Number.isInteger(n)&&n>=-1&&n<=31;
export const strips=rows=>Array.isArray(rows)&&rows.length===5&&rows.every(isRow);
const validDay=d=>Number.isInteger(d)&&d>0&&d<10000000;
const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export const galleryValid=g=>g==null||validDay(g.day)&&Object.entries(g).every(([k,v])=>k==='day'||
  /^[0-6]$/.test(k)&&strips(v));
export const dailyStop=day=>day%6;
export const shownDay=day=>new Date(Date.UTC(2000,0,day+1)).toISOString().slice(0,10);
export function wallValid(r,room,me,prev){
  if(!r||r.room!==room||r.me!==me||typeof r.name!=='string'||r.name.length>100||
    !['host','created','active'].every(k=>typeof r[k]==='boolean')||r.active&&!r.created||
    !hash(r.permit)||!hash(r.cursor)||!validDay(r.day)||!Number.isSafeInteger(r.revision)||
    r.revision<(prev?.revision||0)||r.created!==(r.revision>0)||
    typeof r.now!=='string'||typeof r.until!=='string'||!Number.isFinite(Date.parse(r.now))||
    Date.parse(r.until)!==Date.UTC(2000,0,r.day+2,-8)||
    Date.parse(r.now)>=Date.parse(r.until)||Date.parse(r.now)<Date.parse(r.until)-86400000)return false;
  if(r.same)return !!prev&&r.cursor===prev.cursor&&r.day===prev.day&&r.permit===prev.permit&&
    r.revision===prev.revision&&r.host===prev.host&&r.active===prev.active&&r.name===prev.name;
  if(!r.active)return !r.panels&&!r.archive;
  return Array.isArray(r.panels)&&r.panels.length===7&&r.panels.every(p=>{
    if(!strips(p?.rows)||!Array.isArray(p.clues)||p.clues.length!==10||!p.clues.every(validClue))return false;
    const solution=reason(p.clues,pixels(p.rows));
    return solution.error===-1&&!solution.values.includes(-1);
  })&&Array.isArray(r.archive)&&r.archive.length<=7&&r.archive.every((p,i)=>
    validDay(p?.day)&&p.day>=r.day-7&&p.day<(i?r.archive[i-1].day:r.day)&&strips(p.rows));
}
