import { html } from '../../core/lib.mjs';
import { Img,download } from '../../core/ui.mjs';

// 由植物種類及檔案編號決定的插圖。沒有取用相片，也不拿插圖當作辨識證據。
export const seed=p=>Array.from(p.id||p.title||'').reduce((a,b)=>(a*31+b.charCodeAt(0))%947,17);
export const colors=[['#d08056','#a65336'],['#ab8066','#775742'],['#699d94','#41736c'],['#e4b66a','#bc8146'],['#b59ba7','#865e73']];
export const greens=['#376756','#6a9b72','#8ab883','#477d64','#609480','#9abb83'];
function Leaf({x,y,angle,size,k,wide=1}){
  return html`<g transform=${`translate(${x} ${y}) rotate(${angle}) scale(${size*wide} ${size})`}>
    <path d="M0 1 C-23 -5 -21 -29 -3 -47 Q15 -38 16 -20 Q15 -4 0 1" fill=${greens[k%6]}/>
    <path d="M0 -1 Q4 -22 -3 -45 C-21 -29 -21 -10 0 -1" fill="#234737" opacity=".13"/>
    <path d="M0 5 Q3 -24 -3 -43 M1 -10 Q-5 -15 -11 -16 M1 -20 L10 -29 M0 -27 L-8 -32" stroke="#fff8d3" opacity=".58" stroke-width="1.2" fill="none"/>
  </g>`;
}
export function PlantArt({p,svgRef}){
  const s=seed(p),[clay,shadow]=colors[s%colors.length], kind=p.type;
  const small=kind==='succulent',flower=kind==='flower'||kind==='orchid';
  return html`<svg class="gd-art" ref=${svgRef} xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180" aria-hidden="true">
    <ellipse cx="92" cy="163" rx="51" ry="5.5" fill="#204332" opacity=".10"/>
    <path d="M48 104 L58 154 Q60 166 90 166 Q120 166 122 154 L132 104Z" fill=${clay}/>
    <path d="M48 108L52 125Q90 132 126 125L132 108Z M59 149Q91 159 114 151L124 125L122 155Q120 166 90 166Q60 166 58 154Z" fill=${shadow} opacity=".34"/>
    <path d="M67 135l3 13" stroke="#fffcec" stroke-width="5" opacity=".3" stroke-linecap="round"/>
    <rect x="45" y="101" width="90" height="18" rx="5" fill=${clay}/>
    <ellipse cx="90" cy="103" rx="45" ry="8.5" fill=${shadow}/><ellipse cx="90" cy="103" rx="39" ry="7" fill="#725340"/>
    ${kind==='cactus'?html`<g fill="none" stroke-linecap="round">
      <path d="M86 98V32 M86 69Q54 73 54 51 M91 81Q123 81 123 48" stroke="#508669" stroke-width="25"/>
      <path d="M82 102V35 M80 69Q54 73 54 51 M98 80Q121 81 121 48" stroke="#a9cc87" stroke-width="6"/>
    </g>`:Array.from({length:small?11:7},(_,i)=>{
      const a=(i%2?-1:1)*(i*12+(s%9)-4), y=small?100-3*(i%3):55+i*6;
      const x=90+(i%2?-1:1)*i*4;
      return html`<g key=${i}><path d=${`M90 104 Q${(x+90)/2} ${y+12} ${x} ${y}`} fill="none" stroke="#47684b" stroke-width="3"/>
        <${Leaf} x=${x} y=${y} angle=${a} size=${small?.65+i%3*.08:.78+(i+s)%3*.11} wide=${kind==='fern'?.58:1} k=${s+i}/></g>`;
    })}
    ${flower&&[[-27,54],[12,41],[37,70]].map(([x,y],i)=>html`<g key=${i} transform=${`translate(${x+90} ${y})`}>
      ${[0,72,144,216,288].map(a=>html`<ellipse key=${a} transform=${'rotate('+a+')'} cy="-8.5" rx="6.3" ry="10.5" fill=${i===1?'#fff9d9':'#ef9b8a'}/>`)}
      <circle r="5.8" fill="#d69448"/></g>`)}
    ${kind==='vine'&&Array.from({length:5},(_,i)=>html`<${Leaf} x=${52-i*2} y=${94+i*12} angle=${i%2?130:-125} size=${.55-i*.04} k=${s+i}/>`)}
  </svg>`;
}
export function Picture({p}){return p.cover?html`<${Img} id=${p.cover} alt=${p.title}/>`:html`<${PlantArt} p=${p}/>`;}
export function saveDrawing(p,el){
  if(!el)return;
  const svg=el.cloneNode(true);svg.removeAttribute('class');svg.removeAttribute('aria-hidden');
  const title=document.createElementNS('http://www.w3.org/2000/svg','title');
  title.textContent=p.title;svg.prepend(title);
  download(new XMLSerializer().serializeToString(svg),p.title+'-植物圖鑑.svg','image/svg+xml');
}
