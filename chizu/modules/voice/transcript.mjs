// 時間以秒為單位，不從字數推算。只有來源提供完整的起訖時間才能輸出字幕。
export const TEXT_LIMIT=500000;

export function clock(seconds, milliseconds=false, comma=false){
  const ms=Math.max(0,Math.round((Number(seconds)||0)*1000));
  const part=n=>String(Math.floor(n)).padStart(2,'0');
  const whole=[part(ms/3600000),part(ms/60000%60),part(ms/1000%60)].join(':');
  return milliseconds?whole+(comma?',':'.')+String(ms%1000).padStart(3,'0'):whole;
}
export function timeOf(code){
  const m=/^(?:(\d{1,4}):)?(\d{2}):(\d{2})[.,](\d{3})$/.exec(code);
  if(!m||+m[2]>59||+m[3]>59)return NaN;
  return (+m[1]||0)*3600+(+m[2])*60+(+m[3])+(+m[4])/1000;
}
export const safeName=(name,fallback='語音筆記')=>String(name||'')
  .replace(/[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g,'_')
  .replace(/\.[\w]{2,6}$/,'').replace(/^\.+|\.+$/g,'').trim().slice(0,96)||fallback;

export function rowsOf(source,{ranges=false}={}){
  const normalized=String(source).replace(/\r\n?/g,'\n');
  const text=normalized.trim();
  let cursor=normalized.length-normalized.trimStart().length;
  if(text.length>TEXT_LIMIT)throw new Error('文字超過 50 萬字，請先分段。');
  if(!text)throw new Error('檔案裡沒有文字。');
  const rows=[];
  const vtt=/^WEBVTT(?:$|\s)/.test(text);
  const parts=text.split(/\n[ \t]*\n+/);
  for(const block of parts){
    const start=ranges?normalized.indexOf(block,cursor):0;
    cursor=start+block.length;
    const body=block.trim();
    if(!body)continue;
    if(vtt&&/^(?:NOTE|STYLE|REGION)(?:$|\s)/.test(body))continue;
    const lines=body.split('\n');
    if(vtt&&/^WEBVTT(?:\s|$)/.test(lines[0])){
      if(!lines.some(s=>s.includes('-->')))continue;
      lines.shift();
    }
    // 序號與提示名稱各佔一行，WebVTT 位置設定不屬於台詞。
    const i=lines[0]?.includes('-->')?0:1;
    const code=/^\s*(\S+)\s*-->\s*(\S+)(?:[ \t].*)?$/.exec(lines[i]||'');
    const t=timeOf(code?.[1]),end=timeOf(code?.[2]);
    const text=lines.slice(i+1).join('\n').trim();
    if(!code||!Number.isFinite(t)||!Number.isFinite(end)||end<=t||!text)
      throw new Error('有一段字幕缺少文字或有效時間，請檢查檔案。');
    // 保留來源位置後才能排序。相同台詞可出現多次，不能用全文搜尋定位。
    const from=ranges?start+block.lastIndexOf(text):0;
    rows.push(ranges?{t,end,text,from,to:from+text.length}:{t,end,text});
  }
  if(!rows.length)throw new Error('沒有讀到字幕，請選擇 SRT 或 WebVTT 檔。');
  return rows.sort((a,b)=>a.t-b.t);
}
export const hasTime=r=>Number.isFinite(r?.t)&&r.t>=0&&Number.isFinite(r.end)
  &&Math.round(r.end*1000)>Math.round(r.t*1000);
// 編輯後保留原有字幕順序，避免對譯行與時間軸錯位。原始字幕可有重疊。
export function correctedTime(rows,i,from,to){
  const seconds=value=>{
    const raw=String(value).trim().replace(',','.');
    return /^\d{1,8}(?:\.\d{1,3})?$/.test(raw)?Number(raw):timeOf(raw);
  };
  const t=seconds(from),end=seconds(to);
  if(!rows[i]||!hasTime({t,end})||end>=36000000)
    throw new Error('時間請填到毫秒，結束時間要晚於開始時間。');
  if(i>0&&t<rows[i-1].t||i+1<rows.length&&t>rows[i+1].t)
    throw new Error('開始時間需介於前後兩句的開始時間之間。');
  return {...rows[i],t,end};
}
export const canExport=rows=>!!rows.length&&rows.every(r=>hasTime(r)&&r.text.trim());
export const plain=rows=>rows.map(r=>r.text.trim()).filter(Boolean).join('\n');

export function asCaptions(rows,format='srt'){
  if(!['srt','vtt'].includes(format)||!canExport(rows))throw new Error('缺少完整時間或文字，請匯出純文字。');
  const srt=format==='srt',stamp=n=>clock(n,true,srt);
  return (srt?'':'WEBVTT\n\n')+rows.map((r,i)=>{
    const text=r.text.trim().replace(/\r\n?/g,'\n').replace(/\n[ \t]*\n+/g,'\n');
    return (srt?String(i+1)+'\n':'')+stamp(r.t)+' --> '+stamp(r.end)+'\n'+text;
  }).join('\n\n')+'\n';
}
export function activeCue(rows,time){
  let a=0,b=rows.length;
  while(a<b){
    const m=(a+b)>>1;
    if(rows[m].t<=time)a=m+1;
    else b=m;
  }
  // 字幕可交疊。最近開始的短句已結束時，回到仍在播放的上一句。
  for(let i=a-1;i>=0;i--)if(rows[i].end>time)return i;
  return -1;
}

// 整份字幕以整數毫秒平移。無法保留完整時間時整批拒絕，不截掉第一句。
export function shiftTimes(rows,amount,direction){
  const value=String(amount).trim().replace(',','.');
  if(!/^\d{1,8}(?:\.\d{1,3})?$/.test(value)||!+value||![1,-1].includes(direction))
    throw new Error('請輸入大於零的秒數，最多三位小數。');
  if(!rows.length||!rows.every(hasTime))throw new Error('缺少完整時間或文字，請匯出純文字。');
  const ms=direction*Math.round(+value*1000);
  const move=t=>(Math.round(t*1000)+ms)/1000;
  if(rows.some(r=>move(r.t)<0))throw new Error('提前後有字幕早於零秒，請縮短秒數。');
  if(rows.some(r=>move(r.end)>=36000000))throw new Error('時間超出字幕範圍。');
  return rows.map(r=>({...r,t:move(r.t),end:move(r.end)}));
}

export function secondsFor(rows){
  return rows.reduce((s,r)=>hasTime(r)?Math.max(s,r.end):s,0);
}
const stamp=t=>clock(t,Math.round(t*1000)%1000!==0);
export function asNotes({rows,marks,outline}){
  const body=rows.flatMap(r=>r.text.trim()?[((hasTime(r)?'['+stamp(r.t)+'] ':'')+r.text.trim())]:[]);
  const lists=[];
  if(outline?.points?.length)lists.push(['重點',...outline.points.map(p=>'• '+p)]);
  if(outline?.tasks?.length)lists.push(['待辦建議',...outline.tasks.map(t=>'□ '+t)]);
  if(marks?.length)lists.push(['時間標記',...marks.map(m=>'['+stamp(m.t)+'] '+(m.text.trim()||'標記'))]);
  if(body.length)lists.push(['逐字稿',...body]);
  return lists.map(group=>group.join('\n')).join('\n\n');
}

export async function highlights(text,now){
  if(text.length>TEXT_LIMIT)throw new Error('文字超過 50 萬字，請先分段。');
  const [{summarize},{extractTasks}]=await Promise.all([import('../../text/summary.mjs'),import('../../text/tasks.mjs')]);
  const sample=text.slice(0,50000),summary=summarize(sample,{mode:'points'});
  // 口述常把「待辦：」記成停頓或空格。只調整分析用副本，保留逐字稿和字幕原字。
  const actions=sample.replace(/^([ \t]*(?:待[辦办](?:事[項项])?|to-?do))(?:[ \t]*[，,:：][ \t]*|[ \t]+)([^\r\n]*)$/gim,
    (line,prefix,item)=>{
      const body=item.trim();
      if(!body)return line;
      if(/[？?]$/.test(body)||/^(?:清[單单])?(?:已[經经]?|不用|不必|無需|无需)/.test(body)
        ||/(?:[處处]理完[畢毕]|完成了|做好了|做完了|已取消)[。.!！]?$/.test(body))return '';
      return '\n'+prefix+'：'+body+'\n';
    });
  const tasks=extractTasks(actions,{now}).slice(0,30)
    .map(x=>[x.due,x.dueTime,x.title].filter(Boolean).join(' '));
  return {points:[...new Set(summary.points)],tasks,short:!summary.needed,partial:sample.length<text.length};
}
