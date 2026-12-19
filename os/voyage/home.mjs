import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {goods,skies,pets,land} from './stops.mjs';
import {button,icon,tag,incoming} from './views.mjs';

const select=(id,values,active,label)=>h`<label>${label}<select id="${id}">
  ${Object.keys(values).map(key=>h`<option value="${key}" ${key===active?h`selected`:''}>${t(values[key])}</option>`)}
</select></label>`;
const shape={
  desk:'M2 9h28v11H2ZM4 20v4h3v-4m17 0v4h3v-4M7 12h6v4H7Z',
  stool:'M8 17v9m16-9v9M5 14a11 6 0 1 1 22 0 11 6 0 1 1-22 0Z',
  shelf:'M4 6h24v20H4Zm0 11h24M9 9v7m4-6v6m7-7 3 7M8 20h7m5 1h3',
  mat:'M4 6h24v20H4Zm4 4h16v12H8Zm-6-2h2m-2 8h2m-2 8h2M28 8h2m-2 8h2m-2 8h2',
  pot:'M16 19v8M4 14a12 6 0 1 1 24 0 12 6 0 1 1-24 0ZM9 9V5h5v4',
  plant:'m9 17 2 10h10l2-10ZM16 17v-5C15 6 12 4 6 6q0 8 10 8C15 5 22 3 26 4q0 9-10 10',
  lamp:'M16 16v10m-5 0h10M6 17l5-12h10l5 12Z',
  basket:'M3 17a13 8 0 1 1 26 0 13 8 0 1 1-26 0Zm6 2v-7l4 2h6l4-2v7q-7 5-14 0',
  buoy:'M11 6v5h10V6ZM9 6l7-4 7 4M12 11 8 26h16l-4-15m-9 6h10',
  chime:'M4 8h24M9 8v17m7-17v11m7-11v15M6 4h20',
  fiddle:'M16 28V16C5 17 4 5 9 5q4 0 7 7Q20 0 24 6q6 9-8 10M8 22l8 4 7-4',
  mobile:'M11 5h10M16 21v7M6 13a10 9 0 1 1 20 0 10 9 0 1 1-20 0Z',
  tower:'M5 27h22m-19 0V15h6V5h7v10h4v12m-8-22V1',
  gem:'M6 18V9l10-6 10 6v9l-10 10ZM16 3l-5 11 5 14 5-14Z'
};
const art=k=>h`<svg viewBox="0 0 32 32" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${shape[k]}"/></svg>`;
const xy=(x,y)=>'ABCDEF'[x]+(y+1);
const copy=a=>JSON.parse(JSON.stringify(a));
export class House{
  constructor(catalog,o,toast){
    this.catalog=catalog;
    this.toast=toast;
    this.trip=o;
    this.revert();
  }
  revert(){
    const {layout,weather,lamp,pet}=this.trip.state.home;
    this.original=JSON.stringify({layout,weather,lamp,pet});
    this.edit=JSON.parse(this.original);
    this.selected='';this.rot=0;this.conflict=false;
  }
  get dirty(){return this.original!==JSON.stringify(this.edit)}
  allowed(k){return this.catalog.unlocked(this.trip.state,this.catalog.furniture[k][2]);}
  locate(k){return this.edit.layout.find(a=>a[0]===k)}
  occupy(x,y){
    return this.edit.layout.find(([k,i,j,r])=>{
      const d=this.catalog.furniture[k];
      return x>=i&&y>=j&&x<i+d[r%2]&&y<j+d[1-r%2];
    });
  }
  cell(n){
    const x=n%6,y=Math.floor(n/6),item=this.occupy(x,y),k=item?.[0],name=xy(x,y)+' · '+(k?t(goods[k]):t('空地'));
    return h`<button class="cell ${k?'used':''}" title="${name}" aria-label="${name}" data-act="cell" data-id="${n}" aria-pressed="${!!k&&k===this.selected?'true':'false'}">${k?art(k):xy(x,y)}</button>`;
  }
  render(){
    const o=this.trip;
    return h`${tag(o)}${incoming(o.offer,o)}
      <div class="hd"><h2>${t('旅人的小屋')}</h2>${button('render',t('立體預覽'),'','solid')}</div>
      <div id="room-preview" hidden><div id="canvas"></div><div class="actions center">
        ${button('turn3d',t('左轉'),'left')}${button('turn3d',t('右轉'),'right')}${button('flat',t('收起預覽'))}
      </div></div>
      <div class="cottage" id="tools">${this.tools()}</div>`;
  }
  tools(){
    const o=this.trip,u=o.state.home,d=this.edit,k=this.selected,cur=k&&this.locate(k);
    const placed=this.locate('plant'),canWater=placed&&u.water<6&&(u.day==null||u.day<o.day);
    return h`${this.dirty&&this.conflict?h`<p class="highlight" role="status">${t('其他視窗也調整了小屋。按還原可查看已儲存的配置。')}</p>`:''}
    <section class="paper stack inner">
      <div class="hd"><b>${k?t(goods[k]):t('平面配置')} ${k?h`<small>${cur?xy(cur[1],cur[2]):t('收納中')} · ${this.rot*90}°</small>`:''}</b>
        ${k?button('piece',t('取消選取'),k,'small'):''}</div>
      <div class="tiles">${Array.from({length:30},(_,i)=>this.cell(i))}</div>
      <div class="actions">${k?button('rotate',t('旋轉 90°')):''}${cur?button('putaway',t('收納')):''}</div>
      <p>${t(k?'點選新位置的左上角。多格家具會顯示相同圖案。':'點選家具，再點格子搬動。也能從右側或下方挑選。')}</p>
      <div class="garden"><div>${art('plant')}</div><div class="grow"><b>${t(u.water===6?'星芽開花了':'星芽生長')} · ${u.water}/6</b>
        <small>${t(!placed?'擺好盆栽才能澆水。':this.dirty?'請先儲存小屋。':u.water===6?'旅途再久，花朵也會留下。':canWater?'每天可澆一次，以 UTC 零時為界。':'今天已經澆過水。')}</small></div>
        ${canWater&&!this.dirty?button('water',t('澆水'),'','small'):''}</div>
    </section>
    <section class="paper inner stack">
      <h3>${t('家具與紀念品')}</h3>
      <div class="pieces">${Object.keys(goods).map(id=>{
        const ok=this.allowed(id),size=this.catalog.furniture[id];
        return h`<button data-act="piece" data-id="${id}" aria-pressed="${k===id?'true':'false'}" ${ok?'':h`disabled`}>
          ${ok?art(id):icon('lock')}<span><b>${t(goods[id])}</b>
          <small>${ok?(this.locate(id)?t('已擺放'):size[0]+'×'+size[1]):land(size[2])}</small></span></button>`;
      })}</div>
      <p>${t('走完路線或收集其他世界的章，就能解鎖紀念品。')}</p>
      <div class="settings">${select('sky-choice',skies,d.weather,t('窗景'))}${select('pet',pets,d.pet,t('動物夥伴'))}
        <button data-act="light" aria-pressed="${d.lamp?'true':'false'}" class="btn">${t(d.lamp?'燈亮著':'燈已關')}</button></div>
    </section>
    ${this.dirty?h`<footer class="actions">${button('undo-home',t('還原'))}${button('save-home',t('儲存小屋'),'','solid','tick')}</footer>`:''}`;
  }
  select(k){
    if(!this.allowed(k))return;
    this.selected=k===this.selected?'':k;
    this.rot=this.locate(this.selected)?.[3]||0;
  }
  move(x,y,rot){
    const layout=this.edit.layout.filter(a=>a[0]!==this.selected);
    layout.push([this.selected,x,y,rot]);
    if(!this.catalog.layoutOk(layout,this.trip.state))return this.toast(t('位置重疊或超出地板，請換一格。'),true);
    this.edit.layout=layout;
    this.rot=rot;
  }
  update(act,id){
    const k=this.selected,cur=k&&this.locate(k);
    if(act==='cell'){
      const x=Number(id)%6,y=Math.floor(Number(id)/6);
      if(k)this.move(x,y,this.rot);
      else if(this.occupy(x,y))this.select(this.occupy(x,y)[0]);
      else this.toast(t('請先挑選家具。'));
    }else if(act==='rotate'){
      if(cur)this.move(cur[1],cur[2],(this.rot+1)%4);
      else this.rot=(this.rot+1)%4;
    }else if(act==='putaway'){
      this.edit.layout=this.edit.layout.filter(a=>a[0]!==k);this.selected='';
    }else if(act==='piece')this.select(id);
    else if(act==='light')this.edit.lamp=!this.edit.lamp;
    else if(act==='pet')this.edit.pet=id;
    else if(act==='sky-choice')this.edit.weather=id;
    else if(act==='undo-home')this.revert();
    const el=document.getElementById('tools');
    const focus=document.activeElement,step=focus.dataset?.act,stepId=focus.dataset?.id;
    set(el,this.tools());
    if(focus.id)document.getElementById(focus.id)?.focus({preventScroll:true});
    else if(step)[...el.querySelectorAll('[data-act]')].find(n=>n.dataset.act===step&&n.dataset.id===stepId)?.focus({preventScroll:true});
    this.renderer?.build(this.scene());
  }
  scene(){return {...copy(this.edit),water:this.trip.state.home.water}}
  async preview(){
    const slot=document.getElementById('canvas');
    if(this.renderer){this.focusStage();return;}
    const {view}=await import('./room3d.mjs');
    if(!slot?.isConnected||this.dead||document.hidden)return;
    const zone=document.getElementById('room-preview');
    try{
      zone.hidden=false;
      this.renderer=view(slot,this.scene(),()=>{this.flat();this.toast(t('圖形連線中斷，平面編輯仍可使用。'),true)});
      this.focusStage();
    }catch(e){
      this.flat();
      throw e;
    }
  }
  focusStage(){document.getElementById('room-preview')?.scrollIntoView({block:'nearest'});}
  flat(){
    this.renderer?.close();
    this.renderer=null;
    const slot=document.getElementById('room-preview');
    if(slot)slot.hidden=true;
  }
  retire(){this.dead=true;this.flat()}
}
