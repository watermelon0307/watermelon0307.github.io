// 產生標準 PresentationML。文字是可編輯的文字方塊，圖案是原生向量，不需要字型檔、網路或巨集。
import {zip} from './zip.mjs';
import {escapeXml as esc} from './chars.mjs';
import {maxPages,themeOf} from './deck.mjs';

export const pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/';
const rel=ns+'officeDocument/2006/relationships';
const attrs=`xmlns:a="${ns}drawingml/2006/main" xmlns:p="${ns}presentationml/2006/main" xmlns:r="${rel}"`;
const mime='application/vnd.openxmlformats-officedocument.';
const emu=x=>Math.round(x*9525);
const color=hex=>{
  if(!/^#[\da-f]{6}$/i.test(hex))throw Error('簡報色碼有誤。');
  return `<a:srgbClr val="${hex.slice(1)}"/>`;
};
const fill=hex=>`<a:solidFill>${color(hex)}</a:solidFill>`;
const relations=entries=>decl+`<Relationships xmlns="${ns}package/2006/relationships">`+
  entries.map(([type,path],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${path}"/>`).join('')+'</Relationships>';

function makeTheme(p){
  const scheme={dk1:p.ink,lt1:p.paper,dk2:p.muted,lt2:p.tint,accent1:p.accent,accent2:p.mid,
    accent3:p.deep,accent4:'#41AA96',accent5:'#6B95CE',accent6:'#C47496',hlink:'#1677C1',folHlink:'#913B82'};
  const fonts='<a:latin typeface="Arial"/><a:ea typeface="Noto Sans CJK TC"/><a:cs typeface="Arial"/>';
  const paint='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line=[6350,12700,19050].map(w=>`<a:ln w="${w}">${paint}<a:prstDash val="solid"/></a:ln>`).join('');
  return decl+`<a:theme xmlns:a="${ns}drawingml/2006/main" name="CHIZU"><a:themeElements>
    <a:clrScheme name="CHIZU">${Object.entries(scheme).map(([k,v])=>`<a:${k}>${color(v)}</a:${k}>`).join('')}</a:clrScheme>
    <a:fontScheme name="CHIZU"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme>
    <a:fmtScheme name="CHIZU"><a:fillStyleLst>${paint.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line}</a:lnStyleLst>
      <a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>
      <a:bgFillStyleLst>${paint.repeat(3)}</a:bgFillStyleLst>
    </a:fmtScheme></a:themeElements></a:theme>`;
}
const pt=(x,y)=>`<a:pt x="${emu(x)}" y="${emu(y)}"/>`;
function path({points,w,h}){
  const steps=points.map(([x,y,u,v,t,s],i)=>{
    if(!i)return `<a:moveTo>${pt(x,y)}</a:moveTo>`;
    if(u==null)return `<a:lnTo>${pt(x,y)}</a:lnTo>`;
    return `<a:cubicBezTo>${pt(x,y)}${pt(u,v)}${pt(t,s)}</a:cubicBezTo>`;
  }).join('');
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/>
    <a:pathLst><a:path w="${emu(w)}" h="${emu(h)}">${steps}<a:close/></a:path></a:pathLst></a:custGeom>`;
}
function body(s){
  const align=s.align==='right'?'r':s.align==='center'?'ctr':'l';
  const font=`<a:rPr lang="zh-TW" sz="${Math.round(s.size*75)}" b="${s.bold?1:0}" dirty="0">${fill(s.color)}
    <a:latin typeface="Arial"/><a:ea typeface="Noto Sans CJK TC"/><a:cs typeface="Arial"/></a:rPr>`;
  const run=t=>`<a:r>${font}<a:t>${esc(t)}</a:t></a:r>`;
  const contents=String(s.text).split('\n').map(run).join('<a:br/>');
  const spacing=s.lineHeight?`<a:lnSpc><a:spcPts val="${Math.round(s.lineHeight*75)}"/></a:lnSpc>`:'';
  return `<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:noAutofit/></a:bodyPr>
    <a:lstStyle/><a:p><a:pPr algn="${align}" marL="0" indent="0">${spacing}<a:spcBef><a:spcPts val="0"/></a:spcBef>
    <a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr>${contents}</a:p></p:txBody>`;
}
const decorative=`<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}">
  <adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>`;
function shape(s,index){
  const text=s.kind==='text',id=index+2;
  if(![s.x,s.y,s.w,s.h].every(Number.isFinite)||s.w<=0||s.h<=0||text&&!(s.size>0))throw Error('簡報版面尺寸有誤。');
  const geometry=s.kind==='curve'?path(s):
    `<a:prstGeom prst="${s.kind==='ellipse'?'ellipse':'rect'}"><a:avLst/></a:prstGeom>`;
  const name=(text?(s.title?'標題':'文字'):'圖形')+' '+id;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}">${!text||s.decorative?decorative:''}</p:cNvPr>
    <p:cNvSpPr${text?' txBox="1"':''}/><p:nvPr>${s.title?'<p:ph type="title"/>':''}</p:nvPr></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="${emu(s.x)}" y="${emu(s.y)}"/><a:ext cx="${emu(s.w)}" cy="${emu(s.h)}"/></a:xfrm>
      ${geometry}${text?'<a:noFill/>':fill(s.fill)}<a:ln><a:noFill/></a:ln></p:spPr>${text?body(s):''}</p:sp>`;
}
const tree=items=>`<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
  <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
  ${items.map(shape).join('')}</p:spTree>`;
const colors='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const slide=page=>decl+`<p:sld ${attrs}><p:cSld><p:bg><p:bgPr>${fill(page.bg)}<a:effectLst/></p:bgPr></p:bg>
  ${tree(page.shapes)}</p:cSld>${colors}</p:sld>`;

export function toPPTX(pages,{theme}={}){
  if(!pages.length||pages.length>maxPages)throw Error('簡報頁數有誤。');
  const files={'_rels/.rels':relations([['officeDocument','ppt/presentation.xml']])};
  const parts=[];
  const add=(path,data,type,rels)=>{
    files['ppt/'+path]=data;
    parts.push(`<Override PartName="/ppt/${path}" ContentType="${mime+type}+xml"/>`);
    if(rels){
      const idx=path.lastIndexOf('/')+1;
      files['ppt/'+path.slice(0,idx)+'_rels/'+path.slice(idx)+'.rels']=relations(rels);
    }
  };
  add('theme/theme1.xml',makeTheme(themeOf(theme)),'theme');
  add('slideMasters/slideMaster1.xml',decl+`<p:sldMaster ${attrs}><p:cSld>${tree([])}</p:cSld>
    <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3"
      accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
    <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
    <p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
    'presentationml.slideMaster',[['slideLayout','../slideLayouts/slideLayout1.xml'],['theme','../theme/theme1.xml']]);
  add('slideLayouts/slideLayout1.xml',decl+`<p:sldLayout ${attrs} type="blank" preserve="1"><p:cSld name="空白">
    ${tree([])}</p:cSld>${colors}</p:sldLayout>`,'presentationml.slideLayout',[['slideMaster','../slideMasters/slideMaster1.xml']]);

  const links=[['slideMaster','slideMasters/slideMaster1.xml']];
  const order=pages.map((page,i)=>{
    const path='slides/slide'+(i+1)+'.xml';
    add(path,slide(page),'presentationml.slide',[['slideLayout','../slideLayouts/slideLayout1.xml']]);
    links.push(['slide',path]);
    return `<p:sldId id="${256+i}" r:id="rId${i+2}"/>`;
  }).join('');
  add('presentation.xml',decl+`<p:presentation ${attrs}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
    <p:sldIdLst>${order}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/>
    <p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,'presentationml.presentation.main',links);
  files['[Content_Types].xml']=decl+`<Types xmlns="${ns}package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>${parts.join('')}</Types>`;
  return zip(files);
}
