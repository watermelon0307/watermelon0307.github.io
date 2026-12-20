import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {portrait,mini,icon,print} from './art.mjs';
import {skies,seasons,glyphs} from './palette.mjs';
import {moods,themes,props,caps,coats,colors,reactions,districts,positions,count,region,hasLight,lamp} from './atlas.mjs';

export const button=(act,label,cls='',id='',symbol='',disabled=false)=>h`<button type="button" class="btn ${cls}" data-act="${act}" data-id="${id}" ${disabled?'disabled':''}>${symbol&&icon(symbol)}${label}</button>`;
export const tool=(act,title,symbol,id='')=>h`<button type="button" data-act="${act}" data-id="${id}" class="tool" aria-label="${title}" title="${title}">${icon(symbol)}</button>`;
const option=(act,i,label,on)=>h`<button type="button" data-act="${act}" data-id="${i}" class="choice" aria-pressed="${String(on)}">${label}</button>`;
export const avatarName=a=>t(colors[a%6])+' · '+t(caps[Math.floor(a/6)]);
const place=(x,z)=>t(districts[region(x,z)]?.name||'步橋');
const tagged=(name,s)=>h`<div class="overline">${icon(s)}${name}</div>`;
export const format=layout=>t(moods[layout.sky])+' · '+t(themes[layout.style]);
const progress=lit=>h`<span class="progress" aria-label="${t('點燈進度')} ${count(lit)} / 5">${districts.map((_,i)=>h`<i class="${hasLight(lit,i)?'on':''}"></i>`)}<b>${count(lit)}/5</b></span>`;
export function top(page){
  return h`<div class="row">${tool('back',t('返回'),'back')}
    <span class="brand">WARMTH <strong>WORLD</strong></span>
    <span class="space"></span>
    ${page==='lobby'&&tool('reload',t('更新'),'refresh')}
    ${tool('help',t('玩法'),'help')}</div>`;
}
export function home(state){
  const {avatar,layout,x,z,lit}=state;
  return h`<section class="cover"><div class="intro">
    <div class="eyebrow">THE ISLES <span>✦</span> 01 — 05</div>
    <h1>${t('渡星群島')}</h1>
    <p>${t('沿著海風，點亮五座島的夜。')}</p>
    ${button('solo',t(state.rev?'繼續獨遊':'單人啟程'),'gold','','sail')}
  </div></section>
  <div class="cards">
    <section class="paper personal">
      <div class="row">${tagged(t('我的旅程'),'compass')}<span class="space"></span>${progress(lit)}</div>
      <div class="row identity">${portrait(avatar)}<div><h2>${place(x,z)}</h2><p>${avatarName(avatar)}</p>
        ${button('dress',t('更換化身'),'subtle')} </div></div>
      <small>${t('單人旅程保存在這個帳號的本機資料中，可離線繼續。')}</small>
      ${lit===31&&button('show',t('參觀燈會特展'),'sun','','star')}
    </section>
    <section class="paper editor-card">
      <div>${tagged(t('群島工坊'),'tools')}<h2>${format(layout)}</h2><p>${t('五座島嶼，三十處風景。')}</p></div>
      ${mini(layout,lit)}
      <div class="row wrap">${button('design',t('布置島嶼'),'soft','','tools')}${button('files',t('匯入地圖'),'simple','','open')}</div>
    </section>
    <section class="paper co">
      ${tagged(t('真人聯機'),'group')}<h2>${t('和群友一起點燈')}</h2>
      <p>${t('每場最多八人，沿用 ANGEL.NET 群組。')}</p>
      ${button('authorize',t('群組大廳'),'primary','','arrow')}
    </section>
  </div>
  <div class="foot row wrap"><small>${t('更多旅程')}</small>${button('app',t('旅途手帳'),'simple','Voyage','book')}${button('app',t('虛擬檔案'),'simple','Files','open')}</div>`;
}
export function dress(avatar){
  return h`<div class="closet">${portrait(avatar)}<b>${avatarName(avatar)}</b></div>
    <h3>${t('帽子')}</h3><div class="options">${caps.map((c,i)=>option('cap',i,t(c),i===Math.floor(avatar/6)))}</div>
    <h3>${t('外套')}</h3><div class="options">${coats.map((c,i)=>option('coat',i,h`<i class="dot" style="--tone:${c}"></i>${t(colors[i])}`,i===avatar%6))}</div>
    <div class="confirm">${button('dismiss',t('取消'))}${button('outfit',t('儲存化身'),'primary','','tick')}</div>`;
}
export function design(layout,slot,dirty,undo){
  const {island}=positions[slot],off=island*6;
  return h`<div class="section row"><h1>${t('群島工坊')}</h1><span class="space"></span>
    ${button('undo',t('復原'),'simple','','',!undo)}
    ${button('apply',t('儲存'),'primary','','tick',!dirty)}</div>
  <div class="builder">
    <section class="paper sample">
      <div class="row">${tagged(t('預覽'),'map')}<span class="space"></span><strong>${format(layout)}</strong></div>
      ${mini(layout,0,island,slot)}
      <div class="options">${districts.map(({name},i)=>option('area',i,t(name),i===island))}</div>
      <div class="row wrap">${button('preview',t('走走看'),'soft','','compass')}${button('export',t('另存地圖'),'simple','','save')}</div>
      <small>${t('調整只會套用到單人地圖。已開放的群組地圖保持原樣。')}</small>
    </section>
    <section class="paper choices">
      <h3>${t('時段')}</h3><div class="options">${moods.map((s,i)=>option('sky',i,h`<i class="dot" style="--tone:${skies[i][1]}"></i>${t(s)}`,i===layout.sky))}</div>
      <h3>${t('配色')}</h3><div class="options">${themes.map((s,i)=>option('style',i,h`<i class="dot" style="--tone:${seasons[i][2]}"></i>${t(s)}`,i===layout.style))}</div>
      <h3>${t(districts[island].name)} · ${t('位置')}</h3>
      <div class="locations">${[0,1,2,3,4,5].map(j=>option('slot',off+j,h`<b>${['↖','↙','↗','↘','↑','↓'][j]}</b>${t(props[layout.props[off+j]])}`,off+j===slot))}</div>
      <h3>${t('裝飾')}</h3><div class="locations">${props.map((s,i)=>option('prop',i,t(s),i===layout.props[slot]))}</div>
      <div class="row wrap">${button('reset',t('預設布置'),'simple')}${button('apply',t('儲存地圖'),'primary','','tick',!dirty)}</div>
    </section>
  </div>`;
}
export function files({items,next},cursor){
  const list=items.filter(x=>x.kind==='text');
  return h`<p>${t('從虛擬檔案選擇 .isles.json 地圖，檢查後才會套用。')}</p>
    ${list.map(row=>h`<button type="button" class="file row" data-act="import" data-id="${row.id}">${icon('map')}<bdi>${row.title}</bdi><span class="space"></span>${icon('arrow')}</button>`)}
    ${!list.length&&h`<small>${t('這一頁沒有可匯入的地圖。')}</small>`}
    <div class="confirm">${cursor>0&&button('files',t('上一頁'),'',Math.max(0,cursor-50))}${next!=null&&button('files',t('下一頁'),'',next)}</div>`;
}
export function importMap(name,layout){
  return h`<div class="summary"><bdi>${name}</bdi>${mini(layout,0)}<b>${format(layout)}</b></div>
  <p>${t('先載入工坊。確認儲存後才會更換布置，點燈進度和化身會保留。')}</p>
  <div class="confirm">${button('dismiss',t('取消'))}${button('load',t('載入工坊'),'primary')}</div>`;
}

export function lobby(s,hint,error){
  const ordered=s.rooms.slice().sort((a,b)=>(b.id===hint)-(a.id===hint));
  return h`<div class="section"><h1>${t('群組大廳')}</h1>
    <p>${t('群主開島後，當時已在群內且仍有權限的成員才可加入。')}</p></div>
    ${s.pending&&h`<section class="paper alert">
      <h2>${t('尚未收到確認')}</h2><p>${t('可用同一編號重試。放棄重試不會撤銷伺服器已完成的操作。')}</p>
      <div class="row wrap">${button('discard',t('放棄重試'))}${button('retry',t('重試'),'primary')}</div></section>`}
    ${s.error&&h`<section class="paper alert"><p>${error(s.error)}</p>${!s.pending&&button('reload',t('更新'),'soft','','refresh')}</section>`}
    ${!s.error&&!s.pending&&!ordered.length&&h`<div class="paper empty">
      <p>${s.me?t('目前沒有群組。請到真人聯機建立或加入群組。'):t('正在載入…')}</p>
      ${s.me&&button('app',t('真人聯機'),'primary','Link','group')}</div>`}
    ${ordered.map(({id,name,host,space:g})=>h`<article class="paper channel ${id===hint?'focus':''}">
      <div><small>${host?t('群主'):t('群友')} · ${id.slice(0,8)}</small><h2><bdi>${name}</bdi></h2>
      ${g?h`<div class="row wrap"><b>${format(g)}</b>${progress(g.lit)}</div><small>${g.inside?t('已有裝置在場，請先離場。'):t('場次開放中')}</small>`:
      h`<small>${t('目前沒有可加入的場次。')}</small>`}</div>
      <div class="row wrap">
        ${host&&g&&button('close',t('關閉場次'),'warn',id)}
        ${g?button('enter',t('加入'),'primary',id,'sail',g.inside):host&&button('create',t('開島'),'primary',id,'map')}
      </div></article>`)}`;
}
export function consent(op,room,state){
  return h`<div class="summary"><small>ANGEL.NET · ${room.id.slice(0,8)}</small><h2><bdi>${room.name}</bdi></h2>
    ${op==='create'&&h`${mini(state.layout,0)}<b>${format(state.layout)}</b>`}
    ${op==='enter'&&h`${portrait(state.avatar)}<b>${avatarName(state.avatar)}</b>`}
  </div>
  ${op==='create'&&h`<p>${t('開放給目前合資格的群友。只分享地圖布置，群組會有獨立的點燈進度。')}</p>
    <small>${t('最後一次入場後三十天內可重返。開島不會代發群聊訊息。')}</small>`}
  ${op==='enter'&&h`<p>${t('在場群友可看到你的群名片、化身、遊戲位置和表情。離線後最長四十秒離場。')}</p>
    <small>${t('不會開啟相機、麥克風或取得真實位置。')}</small>`}
  ${op==='close'&&h`<p>${t('所有人都會離場，這場的群組進度無法再繼續。')}</p>`}
  <div class="confirm">${button('dismiss',t('取消'))}${button('confirm',t(({create:'確認開島',enter:'確認加入',close:'確認關閉'})[op]),op==='close'?'danger':'primary')}</div>`;
}
export const mapshell=()=>h`<div class="scene">
  <div id="world" role="application" tabindex="0" aria-label="${t('點選地面移動，或用方向鍵行走。')}"></div>
  <div id="mode" role="status"></div>
  <div id="hud"></div>
  <div id="musicbar" hidden></div>
  <div id="controls" class="tools"></div>
  <div id="dock"></div>
</div>`;
export function hud(model,where){
  const me=model.people.find(p=>p.id===model.me);
  return h`<div class="locator">
    <div>${icon('pin')}<b>${place(me.x,me.z)}</b></div>
    <small>${where} · ${me.x} , ${me.z}</small>
    ${progress(model.lit)}
  </div>`;
}
export function controls(mode,wide,vr,xr){
  return h`${tool('lens',t(wide?'跟隨化身':'全景'),'wide','wide')}
    ${tool('lens',t('放大'),'plus','in')}
    ${tool('lens',t('縮小'),'minus','out')}
    ${mode==='3d'&&tool('lens',t('旋轉鏡頭'),'rotate','rotate')}
    ${mode!=='loading'&&tool('mode',t(mode==='flat'?'切換到立體地圖':'切換到平面地圖'),mode==='flat'?'cube':'map')}
    ${vr&&mode==='3d'&&tool('vr',t(xr?'離開 VR':'進入 VR'),'vr')}`;
}
export function dock(model,where,extra=false){
  const {x,z}=model.people.find(p=>p.id===model.me),i=lamp(x,z);
  const nearby=i>=0;
  const ready=nearby&&!hasLight(model.lit,i);
  const location=region(x,z),n=location>=5?0:location;
  return h`<div class="dockrow">
    ${button('dest',t('地點'),'','','map')}
    ${where==='preview'?button('back',t('回工坊'),'primary','','tools'):
      model.lit===31?button('show',t('燈會特展'),'gold','','star'):
      ready?button('light',t('點燈'),'gold',i,'sun'):
      nearby?button('next',t('下一盞燈'),'primary','','compass'):
      button('jump',t('前往地標'),'primary',n,'pin')}
    ${where==='group'?button('crew',t('在場')+' '+model.people.length,'','','group'):tool('help',t('玩法'),'help')}
    ${where==='group'&&tool('wave',t('表情'),'talk')}
    ${extra&&tool('back',t('離場'),'back')}
  </div>`;
}
export function dest(model){
  return h`<div class="route">${mini(model.layout,model.lit)}<div class="stops">
    ${districts.map(({name},i)=>button('jump',t(name),hasLight(model.lit,i)?'soft':'',i,hasLight(model.lit,i)?'tick':'pin'))}
  </div></div>
  <div class="confirm">${button('lens',t('重設鏡頭'),'simple','reset','compass')}${button('dismiss',t('關閉'))}</div>`;
}
export const signals=()=>h`<p>${t('表情只顯示六秒，每四秒可送一次。')}</p>
  <div class="locations">${reactions.map((label,i)=>button('signal',h`<span class="signal">${glyphs[i]}</span>${t(label)}`,'',i))}</div>`;
export function crew(model,time,tuned){
  return h`<div class="members">
    ${model.people.map(p=>h`<div class="member row">${portrait(p.avatar)}
      <div><bdi>${p.name}</bdi><small>${p.id===model.me?t('我')+' · ':''}${p.host?t('群主'):t('群友')} · ${place(p.x,p.z)}</small></div>
      <span class="space"></span>${p.wave!=null&&Date.parse(p.at)+6000>time&&h`<span class="signal">${glyphs[p.wave]} ${t(reactions[p.wave])}</span>`}
    </div>`)}
  </div>
  <div class="row wrap">${tuned?button('mute',t('關閉配樂'),'soft','','radio'):button('music',t('跟隨配樂'),'primary','','radio')}
    ${button('air',t('群組電台'),'soft','','radio')}${button('leave',t('離場'),'warn')}</div>`;
}
export function help(){
  return h`<ol class="guide">
    <li>${t('點選地面移動，或用方向鍵行走。')}</li>
    <li>${t('點「地點」直接前往地標。靠近後點燈，五盞全亮就能參觀特展。')}</li>
    <li>${t('立體地圖可拖曳旋轉。裝置不支援時可用平面地圖完成旅程。')}</li>
    <li>${t('群組模式離開畫面就會離場。重新加入前須再次確認。')}</li>
  </ol>
  <small>${t('開發中 · VR 頭戴裝置實測與跨世界旅行。')}</small>
  <div class="confirm">${button('dismiss',t('關閉'),'primary')}</div>`;
}

const stories=[
  '紙燈底下貼著五張小紙條。沒有人署名，合起來剛好是一封寄給明天的信。',
  '書屋每逢滿月就換一張書籤。這個月，夾在第三頁的是遠方來的船票。',
  '雲散後，銅鈴響了兩聲。一聲給上山的人，一聲給回家的風。',
  '守燈人把海浪記成了樂譜。最長的那一行，留給沒有星星的夜晚。',
  '末班車穿過霧，月臺還亮著。時鐘慢了一分鐘，正好讓人說完再見。'
];
export const souvenir=(i,layout)=>[t('渡星群島')+' · '+t('燈會特展')+'   5 / 5',
  '0'+(i+1)+'   '+t(districts[i].name),t(stories[i]),format(layout),'WARMTH WORLD'].join('\n\n');
export function gallery(i,layout){
  return h`<div class="exhibit">
    ${print(i,layout.style)}
    <small>${format(layout)} · 0${i+1} / 05</small>
    <h2>${t(districts[i].name)}</h2><p>${t(stories[i])}</p>
  </div>
  <div class="row wrap">${tool('slide',t('上一張'),'back',(i+4)%5)}
    <span class="space"></span>${button('card',t('文字紀念卡'),'soft',i,'save')}<span class="space"></span>
    ${tool('slide',t('下一張'),'arrow',(i+1)%5)}</div>`;
}

const track=id=>t(({orbit:'近地軌道',paper:'紙飛機',signal:'海岸訊號'})[id]);
export function choices(list){
  return h`<p>${t('只播放所選節目的配樂。主持人換曲時會同步切換，離場或斷線後停止。')}</p>
    ${!list.length&&h`<small>${t('這個群組目前沒有可收聽的直播。')}</small>`}
    ${list.map(p=>h`<article class="music-choice"><div><bdi>${p.title}</bdi>
      <small>${p.track?track(p.track):t('等待主持人播放')}</small></div>
      ${button('tune',t('開始收聽'),'primary',p.id,'radio')}</article>`)}
    <div class="confirm">${button('air',t('前往群組電台'),'soft')}${button('dismiss',t('取消'))}</div>`;
}
export function musicBar(now){
  return h`<div class="song">
    ${tool('mute',t('關閉配樂'),'close')}
    <div><strong>${now.loading?t('正在同步…'):now.track?track(now.track):t('等待主持人播放')}</strong>
    <small>ANGEL FM</small></div>
    <span>${now.track?String(now.seconds).padStart(2,'0')+' / 48':''}</span>
  </div>`;
}
