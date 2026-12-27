// 附件和報表內容只當文字顯示，不套翻譯和 HTML。外框維持與匯出相同的比例。
import {rawHtml as html} from '../../core/lib.mjs';

function paint(s){
  const {x,y,w,h,fill}=s;
  if(s.kind==='rect')return html`<rect x=${x} y=${y} width=${w} height=${h} fill=${fill}/>`;
  if(s.kind==='ellipse')return html`<ellipse cx=${x+w/2} cy=${y+h/2} rx=${w/2} ry=${h/2} fill=${fill}/>`;
  if(s.kind==='curve'){
    const d=s.points.map((v,i)=>(i===0?'M':v.length===6?'C':'L')+v.join(' ')).join(' ')+' Z';
    return html`<path d=${d} fill=${fill}/>`;
  }
  const anchor=s.align==='right'?'end':s.align==='center'?'middle':'start';
  const start=x+(anchor==='end'?w:anchor==='middle'?w/2:0);
  return s.text.split('\n').map((row,i)=>html`<text x=${start} y=${y+s.size*1.03+(s.lineHeight||s.size)*i}
    font-weight=${s.bold?700:400} text-anchor=${anchor} font-size=${s.size} fill=${s.color} xml:space="preserve">${row}</text>`);
}

export function Preview({page,label}){
  if(!page)return null;
  return html`<svg viewBox="0 0 1280 720" class="cz-slide-preview" role="img" aria-label=${label} width="100%"
    font-family="Arial, 'Noto Sans CJK TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif"
    style=${{display:'block',width:'100%',height:'auto',aspectRatio:'16/9',background:page.bg,border:'1px solid var(--line-2)',borderRadius:'var(--r-s)'}}>
    <rect x="0" y="0" width="1280" height="720" fill=${page.bg}/>
    ${page.shapes.map(paint)}
  </svg>`;
}
