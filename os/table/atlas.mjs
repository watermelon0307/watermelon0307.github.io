// Public board helpers. The movement overlay is advisory. The server
// independently computes the permitted cost and never accepts a path or score.
import {h,t} from './ui.mjs';
export const symbols={p:'·',r:'⛰',w:'≈',b:'═',x:'▧','?':'?'};
export const terrain=key=>({p:t('平地'),r:t('坡地'),w:t('水面'),b:t('橋面'),x:t('石牆'),'?':t('迷霧')})[key]||'';
export const point=cell=>String.fromCharCode(65+cell%12)+(Math.floor(cell/12)+1);
export const cellOf=p=>p.y*12+p.x;
export const site=p=>p.at?Math.min(11,Math.floor(p.at[0]*12/1000))+12*Math.min(7,Math.floor(p.at[1]*8/600)):-1;
export const distance=(a,b)=>Math.abs(a%12-b%12)+Math.abs(Math.floor(a/12)-Math.floor(b/12));
export const neighbors=p=>[p-12,p+1,p+12,p-1].filter(k=>k>=0&&k<96&&distance(p,k)===1);
export const weight=k=>k==='r'?2:k==='p'||k==='b'?1:Infinity;
export const actorAt=(g,i)=>{
  const n=g.board?.atlas?.actors?.find(a=>a.cell===i)?.i;
  return Number.isInteger(n)?g.scene?.npcs[n]:null;
};
export const near=(g,p,c)=>!g.board?.atlas||!p.at||!!c&&distance(cellOf(c),site(p))<=1;
export function routes(g,pawn) {
  const paths=new Map();
  if(!pawn||!g.board?.atlas)return paths;
  const grid=g.board.atlas.tiles,occupied=new Set(g.cards.map(cellOf));
  const start=cellOf(pawn),open=[{cell:start,cost:0,path:[]}];
  while(open.length){
    open.sort((a,b)=>a.cost-b.cost);
    const from=open.shift();
    if(from.cost>=4)continue;
    for(const cell of neighbors(from.cell)){
      if(occupied.has(cell))continue;
      const cost=from.cost+weight(grid[cell]);
      if(cost>4||paths.get(cell)?.cost<=cost)continue;
      const next={cell,cost,path:from.path.concat(cell)};
      paths.set(cell,next);open.push(next);
    }
  }
  return paths;
}
export function legend(){
  return h`<div class="atlas-key">${['p','r','b','x','w','?'].map(k=>h`<span>
      <b class="ground" data-tile="${k}" aria-hidden="true">${symbols[k]}</b>${terrain(k)}
    </span>`)}</div>`;
}
export function frozen(g) {
  const tiles=g.board?.atlas?.tiles;
  if(!tiles||tiles.length!==96)return '';
  return h`<details class="stack"><summary>${t('戰術地圖')}</summary>
    <div class="gridmap frozen" aria-hidden="true">${[...tiles].map((k,i)=>{
      const pawn=g.cards.find(c=>cellOf(c)===i),actor=actorAt(g,i),spot=g.scene.spots.find(p=>site(p)===i&&!p.used);
      const marked=g.board.marker&&cellOf(g.board.marker)===i;
      return h`<span class="cell" data-tile="${k}">${pawn?h`<span class="token" data-n="${pawn.seat}">${pawn.seat}</span>`:
        actor?'◆':spot?spot.i+1:marked?'✧':symbols[k]}</span>`;
    })}</div>
    ${legend()}
    ${g.board.atlas.actors.map(a=>h`<p>◆ ${g.scene.npcs[a.i]?.name} · ${point(a.cell)}</p>`)}
    ${g.scene.spots.filter(p=>p.at).map(p=>h`<p>${p.i+1} · ${p.label} · ${point(site(p))}</p>`)}
  </details>`;
}
// Keyboard users can traverse a grid without tabbing through 96 controls.
export function gridKeys(event) {
  const el=event.target.closest?.('button.cell');
  const grid=el?.closest('.gridmap');
  if(!grid||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const now=Number(el.dataset.id);
  const n={ArrowLeft:now-1,ArrowRight:now+1,ArrowUp:now-12,ArrowDown:now+12,
    Home:now-now%12,End:now-now%12+11}[event.key];
  if(!Number.isInteger(n))return;
  event.preventDefault();
  if(n<0||n>=96||event.key.startsWith('Arrow')&&distance(now,n)!==1)return;
  const btn=grid.querySelector('button[data-id="'+n+'"]');
  if(!btn||btn.disabled)return;
  grid.querySelectorAll('[tabindex="0"]').forEach(b=>b.tabIndex=-1);
  btn.tabIndex=0;btn.focus();
}
