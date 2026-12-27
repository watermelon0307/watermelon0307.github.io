// 工作室、聊天共用。只讀簡報播放順序中看得見的文字和表格，忽略附註、外部連結、嵌入物件與隱藏的頁。
import {unzip,toText} from './zip.mjs';
import {parseXml,child,children,xmlText,fileFinder,joinPath} from './xml.mjs';

const on=v=>/^(1|true|on)$/i.test(v);
const off=v=>/^(0|false|off)$/i.test(v);
const MB=1024*1024;

function xml(data){
  if(!data)throw Error('簡報缺少必要的頁面或索引。');
  if(data.length>4*MB)throw Error('簡報中有單頁過大，請先拆分。');
  const text=toText(data);
  let tags=0;
  for(let i=text.indexOf('<');i>=0;i=text.indexOf('<',i+1))
    if(++tags>90000)throw Error('簡報頁面太複雜，請簡化後再試。');
  return parseXml(text);
}
function relationships(get,from,type){
  const dir=from.slice(0,from.lastIndexOf('/')+1);
  const file=dir+'_rels/'+from.slice(dir.length)+'.rels';
  const parts=new Map();
  const rels=child(xml(get(file)),'Relationships');
  for(const {attrs:a} of children(rels,'Relationship')){
    if(a.Id && a.Target && String(a.Type).endsWith('/'+type) &&
       !/^external$/i.test(a.TargetMode) && !/^(?:\w+:|[\\/]{2})/.test(a.Target)){
      const path=joinPath(from,a.Target);
      if(/\.xml$/i.test(path))parts.set(a.Id,path);
    }
  }
  return parts;
}
function paragraphs(body){
  const lines=[];
  for(const p of children(body,'a:p')){
    let line='';
    for(const node of children(p)){
      if(node.tag==='a:br')line+='\n';
      if(node.tag==='a:r'||node.tag==='a:fld')line+=xmlText(child(node,'a:t'));
    }
    if(line.trim())lines.push(line.trim());
  }
  return lines;
}
function shapes(group,out,depth=0){
  if(depth>32)throw Error('簡報群組層次太多。');
  for(const shape of children(group)){
    const {tag}=shape;
    if(tag==='mc:AlternateContent'){
      shapes(child(shape,'mc:Choice')||child(shape,'mc:Fallback'),out,depth+1);
      continue;
    }
    const nv=children(shape).find(n=>n.tag.startsWith('p:nv'));
    const props=child(nv,'p:cNvPr');
    if(on(props?.attrs.hidden)||children(child(props,'a:extLst'),'a:ext').some(a=>on(child(a,'adec:decorative')?.attrs.val)))continue;
    const ph=child(child(nv,'p:nvPr'),'p:ph')?.attrs.type;
    if(['sldNum','dt','ftr','hdr'].includes(ph))continue;
    if(tag==='p:grpSp')shapes(shape,out,depth+1);
    if(tag==='p:sp'||tag==='p:cxnSp'){
      const lines=paragraphs(child(shape,'p:txBody'));
      if(!out.title&&['title','ctrTitle'].includes(ph))out.title=lines.join('\n').replace(/([A-Za-zÀ-ɏ0-9])\n([A-Za-zÀ-ɏ0-9])/g,'$1 $2').replace(/\n/g,'');
      else out.lines.push(...lines);
    }
    if(tag==='p:graphicFrame'){
      const table=child(child(child(shape,'a:graphic'),'a:graphicData'),'a:tbl');
      for(const row of children(table,'a:tr')){
        const cells=children(row,'a:tc').map(c=>paragraphs(child(c,'a:txBody')).join(' '));
        if(cells.some(Boolean))out.lines.push(cells.join(' | '));
      }
    }
  }
}

export function readSlides(bytes){
  if(bytes.byteLength>25*MB)throw Error('附件超過 25 MB，請先分段。');
  const get=fileFinder(unzip(bytes,{maxBytes:32*MB,filter:({name})=>
    /(\.xml|\.rels)$/i.test(name)&&!/(?:^|\/)(?:notesSlides|notesMasters|comments|media|embeddings|customXml)\//i.test(name)}));
  const main=relationships(get,'','officeDocument').values().next().value;
  const order=child(child(xml(main&&get(main)),'p:presentation'),'p:sldIdLst');
  if(!order)throw Error('無法讀取簡報的頁面順序。');
  const ids=children(order,'p:sldId');
  if(ids.length>300)throw Error('簡報超過 300 頁，請先分段。');
  const rels=relationships(get,main,'slide');
  const pages=[],seen=new Set();
  let len=0;
  for(const [index,node] of ids.entries()){
    const path=rels.get(node.attrs['r:id']);
    if(!path||seen.has(path))throw Error('簡報的頁面索引有誤。');
    seen.add(path);
    const slide=child(xml(get(path)),'p:sld');
    if(!slide)throw Error('讀不到指定的投影片。');
    if(off(slide.attrs.show))continue;
    const out={title:'',lines:[]};
    shapes(child(child(slide,'p:cSld'),'p:spTree'),out);
    const title=out.title||out.lines.shift()||'',body=out.lines.join('\n');
    if(!title&&!body)continue;
    if((len+=title.length+body.length)>500000)throw Error('文字超過 50 萬字，請先分段。');
    pages.push({page:index+1,title,body});
  }
  return pages;
}

export function pptxToText(bytes){
  return readSlides(bytes).map(s=>'## '+s.title+(s.body?'\n'+s.body:'')).join('\n\n');
}
