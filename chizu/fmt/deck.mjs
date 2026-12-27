// 文件工作室和財務報表共用的 16:9 版面。單位是 96 dpi px，預覽和 PPTX 使用同一批圖形與斷行。
// 不經網路或儲存空間，也不把使用者的文字放進全域量字快取。
export const deckThemes=[
  {id:'cheese',name:'日光',paper:'#FFFAEF',ink:'#382715',muted:'#795435',tint:'#FFE8B4',accent:'#FFBC38',mid:'#D9851C',deep:'#87400C',line:'#EAD5B6'},
  {id:'ocean',name:'遠海',paper:'#F4F9FA',ink:'#142F3B',muted:'#34606A',tint:'#C9ECE6',accent:'#6ED8C8',mid:'#289EA3',deep:'#0F5565',line:'#B9D9DF'},
  {id:'rose',name:'晚霞',paper:'#FFF8F6',ink:'#44233C',muted:'#814B60',tint:'#FFDBC9',accent:'#FFA689',mid:'#C96470',deep:'#862F55',line:'#EAC6CB'},
  {id:'night',name:'月夜',paper:'#162436',ink:'#F2F7FF',muted:'#B7C8E0',tint:'#2A4160',accent:'#8FCEFB',mid:'#5076A9',deep:'#284567',line:'#385375'}
];
export const deckLayouts=[
  {v:'cover',label:'封面'},{v:'points',label:'重點'},{v:'split',label:'分欄'},{v:'quote',label:'引言'}
];
export const themeOf=id=>deckThemes.find(t=>t.id===id)||deckThemes[0];
export const number=n=>String(n).padStart(2,'0');
export const maxPages=240;
const tooBig=()=>{throw Error('簡報太長，請分段製作。');};

// 保留非拉丁文字與組合字元。只對太長放不下的單字再切分。
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh-Hant',{granularity:'grapheme'}):null;
function* graphemes(s){
  if(segmenter){for(const entry of segmenter.segment(s))yield entry.segment;}
  else yield* s;
}
function units(c){
  if(!/^[\u0000-\u00ff]/.test(c))return 1.04;
  if(/[ ilI:.,|!'()]/.test(c))return .36;
  if(/[MW@%#&mw]/.test(c))return .96;
  return /[A-Z]/.test(c)?.79:.65;
}
const widthOf=text=>Array.from(text).reduce((sum,c)=>sum+units(c),0);
export function wrapLines(text,width,size){
  const limit=width/size;
  const result=[];
  let line='',w=0;
  function append(s,n){
    if(w+n>limit&&line){
      result.push(line.trimEnd());
      line='';w=0;
    }
    if(line||s.trim()){line+=s;w+=n;}
  }
  const words=String(text).match(/[A-Za-z0-9À-ɏ'’._/:+-]+|[ \t]+|[^\x00-\xff]+|./gu)||[];
  for(const token of words){
    if(!token.trim()){if(line&&w+.36<=limit)append(' ',.36);continue;}
    const unitsNeeded=widthOf(token);
    if(/^[\x00-\xff]/.test(token)&&unitsNeeded<=limit)append(token,unitsNeeded);
    else for(const c of graphemes(token))append(c,units(c));
  }
  if(line)result.push(line.trimEnd());
  return result;
}
export function lineSize(text,width,ceiling=28){
  return Math.min(ceiling,Math.floor(width/Math.max(1,widthOf(String(text)))));
}

export function pageCanvas(theme,section=0){
  return {bg:theme.paper,shapes:[],section};
}
export function box(page,x,y,w,h,fill,kind='rect'){
  page.shapes.push({kind,x,y,w,h,fill});
}
export function label(page,value,x,y,w,size,color,options={}){
  if(value==null||value==='')return;
  page.shapes.push({kind:'text',text:String(value),x,y,w,h:Math.ceil(size*1.38),size,color,...options});
}
export function kicker(page,p,text){
  box(page,76,56,24,6,p.accent);
  label(page,text,115,46,950,18,p.muted,{bold:true,decorative:true});
}
export function paginate(pages,p){
  if(pages.length>maxPages)tooBig();
  pages.forEach((page,i)=>label(page,number(i+1)+'   /   '+number(pages.length),1022,46,182,18,p.muted,
    {align:'right',bold:true,decorative:true}));
  return pages;
}
const curve=(page,fill,points)=>page.shapes.push({kind:'curve',fill,x:0,y:0,w:1280,h:720,points});
export function panorama(page,p){
  box(page,928,279,226,226,p.accent,'ellipse');
  curve(page,p.tint,[[0,588],[323,540,357,662,576,562],[855,436,1096,388,1280,432],[1280,720],[0,720]]);
  curve(page,p.mid,[[0,651],[546,487,809,765,1280,473],[1280,720],[0,720]]);
  curve(page,p.deep,[[0,660],[442,543,653,724,940,642],[1085,600,1192,604,1280,616],[1280,720],[0,720]]);
  // 右上稜線的細線是原生自由曲線。
  curve(page,p.paper,[[855,534],[1012,484,1162,470,1280,469],[1280,471],[1162,472,1012,486,855,534]]);
}

function plain(t){
  return t.replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
    .replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/^\s*[-*•]\s+/,'').trim();
}
export function outline(text='',title=''){
  text=String(text).trim();
  title=String(title).trim();
  if(text.length>60000||title.length>300)tooBig();
  const sections=[];
  let current;
  const add=(name,layout)=>{
    if(sections.length>=120)tooBig();
    current={title:name,layout,body:''};
    sections.push(current);
  };
  let hasTitle=false;
  for(const raw of text.split(/\r?\n/)){
    const line=raw.trim();
    if(!line)continue;
    if(/^(-{3,}|\*{3,})$/.test(line)){current=null;continue;}
    const heading=line.match(/^(#{1,6})\s+(.+)$/);
    if(heading){
      const name=plain(heading[2]);
      if(!sections.length&&title&&heading[1]!=='#'&&name!==title)add(title,'cover');
      add(name,!sections.length?'cover':'points');
      hasTitle=true;continue;
    }
    const body=plain(line);
    if(!body)continue;
    if(!current){
      if(!sections.length&&title)add(title,'cover');
      else if(body.length<48){add(body,sections.length?'points':'cover');continue;}
      else add(title||'簡報',sections.length?'points':'cover');
    }
    current.body+=(current.body?'\n':'')+body;
  }
  if(!sections.length)add(title||'簡報','cover');
  if(!hasTitle&&sections.length===1&&sections[0].body.length>120){
    const body=sections[0].body;
    sections[0].body='';
    add(sections[0].title,'points');
    current.body=body;
  }
  return sections;
}

// 優先整段換頁。單段本身超出一頁才拆行，所有內容都保留，絕不靜默截斷。
function groupLines(lines,max){
  const groups=[];
  let page=[],used=0;
  function flush(){
    if(groups.length>=maxPages)tooBig();
    groups.push(page);
    page=[];used=0;
  }
  for(let i=0;i<lines.length;i++){
    const block=lines[i];
    if(page.length&&used+block.length+.55>max)flush();
    for(let at=0;at<block.length;at+=max){
      if(at>0)flush();
      const rows=block.slice(at,at+max);
      page.push({n:i+1,rows});
      used+=rows.length+.55;
    }
  }
  if(page.length||!groups.length)flush();
  return groups;
}
const headOptions={bold:true,title:true};
function drawText(page,lines,x,y,w,size,color,opts={},leading=1.49){
  if(!lines.length)return;
  const lineHeight=size*leading;
  label(page,lines.join('\n'),x,y,w,size,color,{
    ...opts,lineHeight,h:Math.ceil((lines.length-1)*lineHeight+size*1.38)
  });
}
function landscape(title,body,p,section,brand){
  const page=pageCanvas(p,section);
  const head=wrapLines(title,785,62);
  const rows=body.flatMap(l=>wrapLines(l,760,28));
  if(head.length>3||rows.length>3)return null;
  kicker(page,p,brand);
  const y=292-((head.length*79+rows.length*42)/2);
  drawText(page,head,74,y,805,62,p.ink,headOptions,1.28);
  drawText(page,rows,78,y+head.length*79+23,770,28,p.muted);
  panorama(page,p);
  return page;
}
function numbered(title,body,p,section,brand,layout){
  let split=layout==='split',quote=layout==='quote';
  let size=split?46:quote?31:44;
  let head=wrapLines(title,split?362:1108,size);
  if(head.length>(split?6:2)){
    split=false;size=32;
    head=wrapLines(title,1104,size);
  }
  if(head.length>3){
    body=[title,...body];
    head=[head[0]+'…'];
  }
  const font=quote?42:split?27:30;
  const width=quote?1000:split?606:1022;
  const step=font*1.42;
  const top=split?144:112+head.length*size*1.32+40;
  const groups=groupLines(body.map(t=>wrapLines(t,width,font)),Math.max(3,Math.floor((653-top)/step)));
  return groups.map(group=>{
    const page=pageCanvas(p,section);
    if(split){
      box(page,0,0,486,720,p.tint);
      box(page,76,613,86,9,p.accent);
      drawText(page,head,74,300-(head.length-1)*32,363,size,p.ink,headOptions,1.35);
    }else{
      drawText(page,head,74,110,1122,size,quote?p.muted:p.ink,headOptions,1.32);
      box(page,76,top-23,1128,2,p.line);
    }
    kicker(page,p,brand);
    const unit=group.reduce((sum,g)=>sum+g.rows.length+.55,0)-.55;
    let y=top+Math.max(0,Math.round((653-top-step*unit)/2));
    const left=split?535:78;
    if(quote)box(page,left,y+8,8,Math.max(68,step*unit-10),p.accent);
    for(const g of group){
      if(!quote){
        label(page,number(g.n),left,y+4,64,21,p.muted,{bold:true,decorative:true});
        box(page,left,y+37,28,4,p.accent);
      }
      drawText(page,g.rows,left+(quote?42:68),y,width+14,font,p.ink,{bold:quote},1.42);
      y+=step*(g.rows.length+.55);
    }
    return page;
  });
}
export function design(segments,{theme,brand='CHIZU STUDIO',withNumbers=true}={}){
  if(!Array.isArray(segments)||!segments.length)throw Error('請先加入一頁簡報。');
  const p=themeOf(theme);
  const slides=[];
  let count=0;
  segments.forEach(({title,body,layout},section)=>{
    const name=String(title||'').replace(/\s+/g,' ').trim();
    const source=String(body||'');
    if((count+=source.length+name.length)>65000)tooBig();
    const lines=source.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    const cover=layout==='cover'&&landscape(name,lines,p,section,brand);
    slides.push(...(cover?[cover]:numbered(name,lines,p,section,brand,layout)));
    if(slides.length>maxPages)tooBig();
  });
  return withNumbers?paginate(slides,p):slides;
}
