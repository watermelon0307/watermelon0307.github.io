// 課表只接受明確的星期和起訖時間。不能從「第一節」自行猜測各校的時段。
import {parseDelimited,toDelimited,decodeText} from '../../calc/csv.mjs';
const clean=v=>String(v??'').normalize('NFKC').trim();
const key=v=>clean(v).toLowerCase().replace(/\s+/g,'');
const labels=['一','二','三','四','五','六','日'];
const days=new Map(labels.flatMap((d,i)=>[d,String(i+1),['mon','tue','wed','thu','fri','sat','sun'][i],
  ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][i],
  '月火水木金土日'[i]+'曜','月火水木金土日'[i]+'曜日','월화수목금토일'[i]+'요일'].map(n=>[n,i+1])));
export const weekday=v=>days.get(key(v).replace(/^(?:星期|週|周|禮拜|礼拜)/,'').replace(/^天$/,'日').replace(/\.$/,''))||0;
export const dayTitle=d=>'週'+labels[d-1];
const time=v=>{
  const text=key(v),match=text.match(/^([01]?\d|2[0-3])[:時时]([0-5]\d)分?$/);
  if(match)return match[1].padStart(2,'0')+':'+match[2];
  return '';
};
const pair=v=>{
  const parts=clean(v).split(/\s*(?:->|[-–—−～〜\x7e至到])\s*/);
  return parts.length===2?parts.map(time):[];
};
const valid=(a,b)=>!!(a&&b&&a<b);
const absent=v=>/^(?:[-—–]+|空堂|休息|午休)?$/.test(v);
const compact=v=>String(v??'').replace(/[\n\r\t]+/g,' ').trim();
const maxSize=160000;
const tooBig='課表太大，請分批匯入。';
export const formatRows=rows=>toDelimited(rows.map(r=>[dayTitle(r.day),r.start,r.end,r.title,r.location]),',',{newline:'\n'});

function columns(values){
  const fields={};
  const head=[
    ['day',/^(?:星期|週幾|周几|曜日|day|weekday)$/],
    ['start',/^(?:開始|開始時間|开始|开始时间|上課時間|起始時間|start|starttime)$/],
    ['end',/^(?:結束|結束時間|结束|结束时间|下課時間|end|endtime)$/],
    ['period',/^(?:時間|时间|上課時段|時段|时段|time|hours)$/],
    ['title',/^(?:課程|課程名稱|課名|科目|课程|课程名称|课名|科目名稱|course|subject|title)$/],
    ['room',/^(?:教室|地點|地点|上課地點|room|location)$/]
  ];
  values.forEach((v,i)=>{
    for(const [k,test] of head)if(test.test(key(v)))fields[k]=i;
  });
  return fields;
}
export function lessons(input){
  const data=String(input||'').replace(/^\ufeff/,'');
  if(data.length>maxSize)throw Error(tooBig);
  if(!data.trim())return {rows:[],errors:[],grid:false};
  // 先保留試算表的空白格。只有逐行輸入才接受全形逗號。
  const source=/[\t,;]/.test(data)?data:data.replaceAll('，',',');
  const {rows:raw,broken}=parseDelimited(source,{delimiter:source.includes('\t')?'\t':null});
  if(broken)throw Error('請檢查課表的引號及分隔符號。');
  if(raw.length>500||raw.some(row=>row.length>80))throw Error(tooBig);
  const rows=[],errors=[];
  const fail=i=>{if(!errors.includes(i+1))errors.push(i+1);};
  const add=(i,day,start,end,subject,room='')=>{
    if(!day||!valid(start,end)||!subject||subject.length>180||room.length>180)return fail(i);
    if(rows.length>=100)throw Error('每次最多匯入 100 堂課。');
    rows.push({day,start,end,title:subject,location:room,source:i+1});
  };
  const top=raw.findIndex(row=>row.some(v=>v.trim()));
  if(top<0)return {rows,errors,grid:false};
  const header=raw[top],f=columns(header);
  const list=f.day!=null&&f.title!=null;
  const map=header.map((v,i)=>({day:weekday(v),i})).filter(x=>x.day);
  const grid=!list&&map.length>0&&(f.period!=null||f.start!=null||!header[0].trim()||map.length>1&&
    header.every(v=>!v.trim()||weekday(v)||/^(?:節次|节次|period|時間表)$/i.test(clean(v))));
  if(grid&&new Set(map.map(x=>x.day)).size!==map.length)throw Error('同一天出現多次，請檢查星期欄。');
  for(let i=top+(grid||list?1:0);i<raw.length;i++){
    const cells=raw[i].map(compact);
    if(!cells.some(Boolean))continue;
    if(grid){
      const slots=map.filter(c=>!absent(cells[c.i]||''));
      if(!slots.length){
        if(cells.some((cell,k)=>!absent(cell)&&k>=(map[0]?.i??0)&&!map.some(x=>x.i===k)))fail(i);
        continue;
      }
      const [start,end]=f.start!=null&&f.end!=null?[time(cells[f.start]),time(cells[f.end])]:pair(cells[f.period??0]);
      if(!valid(start,end)){fail(i);continue;}
      for(const {day,i:col} of slots){
        const [subject,room='']=cells[col].split(/\s*[@＠]\s*/);
        if(cells[col].split(/[@＠]/).length>2){fail(i);continue;}
        add(i,day,start,end,subject,room);
      }
      // 星期欄空白、拼錯或資料多出一格時不丟棄該列內容。
      if(cells.some((cell,k)=>!absent(cell)&&k>=map[0].i&&!map.some(x=>x.i===k)&&![f.start,f.end,f.period].includes(k)))fail(i);
    }else if(list){
      const [start,end]=f.start!=null&&f.end!=null?[time(cells[f.start]),time(cells[f.end])]:pair(cells[f.period]);
      add(i,weekday(cells[f.day]),start,end,cells[f.title],cells[f.room]);
    }else if(cells.length===1){
      // 本機文字辨識通常以空格隔開星期、時間和課名，只讀能一一對上的列。
      const single=clean(cells[0]).match(/^(\S+?)\s+(\d{1,2}:\d\d)(?:\s*[-–—−\x7e〜至到]\s*|\s+)(\d{1,2}:\d\d)\s+(.+?)\s*(?:@\s*([^@]+))?$/);
      if(!single){fail(i);continue;}
      const [,day,start,end,title,location]=single;
      add(i,weekday(day),time(start),time(end),title.trim(),location?.trim());
    }else{
      const [day,a,b,c,d]=cells;
      const span=pair(a);
      if(span.length&&cells.length<=4)add(i,weekday(day),span[0],span[1],b,c);
      else if(cells.length<=5)add(i,weekday(day),time(a),time(b),c,d);
      else fail(i);
    }
  }
  return {rows,errors,grid};
}

export async function timetableFiles(file){
  if(!file||!/\.(?:csv|tsv|txt|xlsx)$/i.test(file.name))throw Error('請選擇 CSV、TSV、TXT 或 XLSX 課表。');
  if(file.size>8*1024*1024)throw Error(tooBig);
  const data=new Uint8Array(await file.arrayBuffer());
  if(!/\.xlsx$/i.test(file.name)){
    if(data.length>maxSize*4)throw Error(tooBig);
    const text=decodeText(data).text;
    if(text.length>maxSize)throw Error(tooBig);
    return [{name:file.name,text}];
  }
  const {Book,fromXLSX,toCSV}=await import('../../calc/sheet.mjs');
  const book=new Book(fromXLSX(data),{now:new Date().toISOString()});
  const sheets=book.sheets.filter(s=>!s.hidden);
  if(!sheets.length)throw Error('找不到可讀的工作表。');
  if(sheets.length>24)throw Error(tooBig);
  return sheets.map(s=>{
    const bounds=s.bounds();
    if(bounds&&(bounds.r2>=500||bounds.c2>=80))throw Error(tooBig);
    const text=toCSV(s,{visible:true,bom:false});
    if(text.length>maxSize)throw Error(tooBig);
    return {name:s.name,text};
  });
}
