// A host-only, in-memory draft. Keep only the names needed for placement.
// The complete manuscript, notes and branch conditions never enter the sheet.
import {h,t,btn,select,label} from './ui.mjs';
import {symbols,terrain,legend,weight,point,site,cellOf,neighbors,distance} from './atlas.mjs';
const cells=Array.from({length:96},(_,i)=>i);
const change=(s,i,c)=>s.slice(0,i)+c+s.slice(i+1);
const blocked=(chart,i)=>i>=0&&!Number.isFinite(weight(chart.tiles[i]));
const stored=(d,id)=>Object.hasOwn(d.charts,id)?d.charts[id]:null;
const equal=(a,b)=>a===b||!!a&&!!b&&a.tiles===b.tiles&&a.seen===b.seen
  &&a.actors.join()===b.actors.join()&&a.spots.join()===b.spots.join();
const project=d=>d.story.scenes.map(scene=>({
  id:scene.id,name:scene.name,
  actors:d.story.npcs.filter(p=>scene.npcs.includes(p.id)).map(p=>p.name),
  spots:scene.spots.map(p=>p.label),defaults:scene.spots.map(site),chart:stored(d,scene.id)
}));
const full=value=>value.repeat(96);
const blank=scene=>({tiles:full('p'),seen:full('1'),actors:scene.actors.map(()=>-1),spots:scene.defaults});
const verdict=(pins,field,scene,known)=>pins.map((cell,i)=>({
  cell,i,name:scene[field][i],visible:cell<0||known[cell]==='1'
}));

// Mirror atlas_arrive for the review only. Which positions will actually be
// used when entering a future scene depends on the party at that time.
export function preview(scene,chart,party,onsite) {
  let seen=chart.seen,reason='';
  const pawns=party.map(p=>({seat:p.seat,cell:cellOf(p),name:p.name})).sort((a,b)=>a.seat-b.seat);
  if(cells.filter(i=>!blocked(chart,i)).length<8)reason=t('請保留至少八格可通行的地形。');
  else if(chart.actors.concat(chart.spots).some(i=>blocked(chart,i)))reason=t('請把人物和調查點移到能通行的格子。');
  else if(new Set(chart.actors.filter(i=>i>=0)).size!==chart.actors.filter(i=>i>=0).length)
    reason=t('兩名場景人物不能站在同一格。');
  for(const pawn of pawns){
    if(blocked(chart,pawn.cell)){
      if(onsite){reason=reason||t('不能在角色腳下畫石牆或水面。');continue;}
      const free=cells.filter(i=>!blocked(chart,i)&&!pawns.some(p=>p.cell===i))
        .sort((a,b)=>distance(a,pawn.cell)-distance(b,pawn.cell)||a-b);
      if(!free.length)continue;
      pawn.cell=free[0];
    }
    for(const i of [pawn.cell,...neighbors(pawn.cell)])seen=change(seen,i,'1');
  }
  return {reason,seen,pawns,actors:verdict(chart.actors,'actors',scene,seen),
    spots:verdict(chart.spots,'spots',scene,seen)};
}

export class ChartDraft {
  constructor(d){
    this.game=d.game;this.rev=d.rev;this.current=d.scene;this.list=project(d);
    this.scene=null;this.pane='list';this.returnTo='';this.conflict=false;
  }
  get dirty(){return !!this.scene&&!equal(this.chart,this.original);}
  get choices(){
    return [...['p','r','b','x','w'].map(k=>[k,symbols[k]+' '+terrain(k)]),
      ['0',t('覆蓋迷霧')],['1',t('揭開迷霧')],
      ...this.scene.actors.map((name,i)=>['a'+i,'◆ '+name]),
      ...this.scene.spots.map((name,i)=>['s'+i,(i+1)+' · '+name])];
  }
  select(index) {
    if(this.pane!=='list'||!this.list[index])return;
    this.scene=this.list[index];
    this.chart=this.original=this.scene.chart||blank(this.scene);
    this.undo=[];this.redo=[];this.brush='r';this.cursor=0;this.pane='draw';
  }
  update(d) {
    if(d.game!==this.game||this.conflict)return;
    if(this.scene&&!equal(this.scene.chart,stored(d,this.scene.id))){
      this.conflict=true;
      return;
    }
    this.list=project(d);this.rev=d.rev;this.current=d.scene;
    // A formerly correct preview may now disclose different positions.
    if(this.scene)this.pane='draw';
    else this.pane='list';
  }
  push(chart){
    if(equal(this.chart,chart))return;
    this.undo.push(this.chart);
    if(this.undo.length>60)this.undo.shift();
    this.redo=[];this.chart=chart;
  }
  paint(cell){
    if(this.pane!=='draw'||!Number.isInteger(cell)||cell< -1||cell>95)return;
    const brush=this.brush,chart=this.chart;
    if(!this.choices.some(([key])=>key===brush))return;
    if(cell>=0)this.cursor=cell;
    if(/^[as]\d+$/.test(brush)){
      const field=brush[0]==='a'?'actors':'spots',pins=chart[field].slice();
      pins[Number(brush.slice(1))]=cell;
      this.push({...chart,[field]:pins});
    }else if(cell>=0){
      const prop=/^[01]$/.test(brush)?'seen':'tiles';
      this.push({...chart,[prop]:change(chart[prop],cell,brush)});
    }
  }
  review(g) {
    return preview(this.scene,this.chart,g.cards,this.current===this.scene.id&&g.phase!=='lobby');
  }
  valid(g){
    return !!(g?.host&&g.game===this.game&&g.rev===this.rev&&g.phase!=='finished'&&!this.conflict);
  }
  payload(g) {
    if(!this.valid(g)||!this.scene)return null;
    const base={scene:this.scene.id,confirm:true};
    if(this.pane==='reset'&&this.scene.chart)return {...base,reset:true};
    if(this.pane==='review'&&!this.review(g).reason)return {...base,...this.chart};
    return null;
  }
  step(action,id,g) {
    if(action==='mapScene')return this.select(Number(id));
    if(action==='mapCancel'&&this.pane==='discard'){this.pane=this.returnTo;return;}
    if(action==='mapEdit'&&['review','reset'].includes(this.pane)){this.pane='draw';return;}
    if(this.pane!=='draw')return;
    if(action==='mapCell')this.paint(Number(id));
    if(action==='mapRemove')this.paint(-1);
    if(action==='mapCover'||action==='mapReveal')this.push({...this.chart,seen:full(action==='mapCover'?'0':'1')});
    if(action==='mapUndo'&&this.undo.length){this.redo.push(this.chart);this.chart=this.undo.pop();}
    if(action==='mapRedo'&&this.redo.length){this.undo.push(this.chart);this.chart=this.redo.pop();}
    if(action==='mapReview'&&this.valid(g)&&!this.review(g).reason)this.pane='review';
    if(action==='mapReset'&&this.valid(g)&&this.scene.chart)this.pane='reset';
    if(action==='mapList'&&!this.dirty){this.pane='list';this.scene=null;}
  }
  leave() {
    if(!this.dirty)return true;
    if(this.pane!=='discard'){this.returnTo=this.pane;this.pane='discard';}
    else this.pane=this.returnTo;
    return false;
  }
}
function board(editor,view,review) {
  const chart=editor.chart;
  const available=p=>p.visible||!review;
  const actors=view.actors.filter(available),spots=view.spots.filter(available);
  const grid=cells.map(i=>{
    const fog=view.seen[i]==='0',k=review&&fog?'?':chart.tiles[i];
    const actor=actors.find(p=>p.cell===i),pawn=view.pawns.find(p=>p.cell===i);
    const clues=spots.filter(p=>p.cell===i);
    const name=[point(i),terrain(k),pawn?.name,actor?.name,...clues.map(c=>c.name),
      !review&&fog&&t('迷霧')].filter(Boolean).join(' · ');
    const cls='cell'+(!review&&fog?' veiled':'')+(clues.length?' spot':'');
    const body=pawn?h`<span class="token" data-n="${pawn.seat}">${pawn.seat}</span>`:
      clues.length?h`<b>${clues[0].i+1}</b>`:actor?'◆':symbols[k];
    if(review)return h`<span role="img" aria-label="${name}" title="${name}" class="${cls}" data-tile="${k}">${body}</span>`;
    return h`<button type="button" title="${name}" aria-label="${name}" class="${cls}" data-tile="${k}"
      data-act="mapCell" data-id="${i}" tabindex="${editor.cursor===i?0:-1}">${body}</button>`;
  });
  const position=p=>h`${p.name} · ${p.cell<0?t('未定位'):point(p.cell)} ${!review&&!p.visible&&t('迷霧')}`;
  return h`<div class="map-scroll"><div class="gridmap ${review?'frozen':''}">${grid}</div></div>
    <div class="line"><small>${t('已探索')} ${view.seen.replaceAll('0','').length} / 96</small>
      ${btn('zoomGrid',t('切換格子大小'),'quiet')}</div>
    ${legend()}
    ${view.pawns.map(p=>h`<small>${p.seat} · ${p.name} · ${point(p.cell)}</small>`)}
    ${actors.map(p=>h`<small>◆ ${position(p)}</small>`)}
    ${spots.map(p=>h`<small>${p.i+1} · ${position(p)}</small>`)}`;
}
export function editorBody(editor,g) {
  const scene=editor.scene,pane=editor.pane;
  if(pane==='discard')return h`<p>${t('關閉會捨棄這份地圖草稿。')}</p>
    <div class="row">${btn('mapCancel',t('繼續編輯'),'soft')}${btn('mapDiscard',t('捨棄草稿'),'warn')}</div>`;
  if(editor.conflict)return h`<p class="error" role="alert">${t('這一幕的地圖已變動。請重新開啟編輯器查看新版本。')}</p>
    ${btn('mapDiscard',t('捨棄草稿'),'warn')}`;
  if(!editor.valid(g))return h`<p role="status">${t('戰役進度已更新。請先重新核對地圖和角色位置。')}</p>
    ${btn('mapRefresh',t('重新核對'),'primary')}`;
  if(!scene)return h`<small>${t('只有主持人能編輯。每次儲存一幕，斷線或切到背景會清除未送出的草稿。')}</small>
    ${editor.list.map((s,i)=>btn('mapScene',h`<span>${s.name}</span>
      <small>${s.chart?t('戰術地圖'):t('一般地圖')}</small>`,s.id===editor.current?'soft':'',i))}`;
  const header=h`<div class="line"><h3>${scene.name}</h3><small>#${g.rev}</small></div>`;
  const warning=h`<small>${t('覆蓋迷霧無法收回已公開的內容、發言或紀錄點。')}</small>`;
  if(pane==='reset')return h`${header}<p>${t('還原會移除此幕的地形與迷霧，所有場景人物和調查點都會公開。')}</p>
    ${warning}<div class="row">${btn('mapEdit',t('取消'))}${btn('mapApply',t('確認還原'),'warn')}</div>`;
  const view=editor.review(g);
  const hint=h`<small>${t('角色同格和上下左右會自動揭開，未定位的人物與調查點一律公開。')}</small>
    ${(editor.current!==scene.id||g.phase==='lobby')&&h`<small>${t('以目前隊伍試算。入場時依實際位置調整，遇到障礙會移到最近的空格。')}</small>`}`;
  if(pane==='review')return h`${header}<b>${t('玩家視角預覽')}</b>${hint}
    ${board(editor,view,true)}${warning}
    <div class="row">${btn('mapEdit',t('繼續編輯'))}${btn('mapApply',t('確認套用地圖'),'primary','',!!view.reason)}</div>`;
  const pin=/^[as]/.test(editor.brush);
  return h`${header}
    <div class="line">${btn('mapList',t('選擇場景'),'quiet','',editor.dirty)}
      ${scene.chart&&btn('mapReset',t('還原一般地圖'),'warn')}</div>
    <div class="line">${btn('mapUndo',t('復原'),'','',!editor.undo.length)}${btn('mapRedo',t('重做'),'','',!editor.redo.length)}
      ${btn('mapReview',t('預覽'),'primary','',!!view.reason)}</div>
    ${label(t('選好畫筆後點格子'),select('brush',editor.choices,editor.brush))}
    <div class="row">${pin&&btn('mapRemove',t('取消定位'))}
      ${btn('mapCover',t('全部覆霧'))}${btn('mapReveal',t('全部揭開'))}</div>
    ${view.reason&&h`<small class="error" role="alert">${view.reason}</small>`}
    ${board(editor,view,false)}${hint}
    <small>${t('斜紋表示玩家看不到的格子。請替隊伍留下可以前進的路。')}</small>
    ${btn('mapReview',t('玩家視角預覽'),'primary','',!!view.reason)}`;
}
