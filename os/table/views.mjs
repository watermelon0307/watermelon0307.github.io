import {h,t,label,select,area,input,btn,submit,tool,icon,title,attr,attrs,sign,phase,rules,current,canMove,time} from './ui.mjs';
import {cellOf,site,near,terrain,symbols,weight,actorAt,routes,legend,frozen,point as coord} from './atlas.mjs';
const ready=g=>g.phase==='lobby'||g.phase==='paused';
const active=g=>g.phase==='active';
const finished=g=>g.phase==='finished';
const badge=s=>h`<span class="tag">${s}</span>`;
const hint=s=>h`<p class="hint">${s}</p>`;
const go=(key,s)=>btn('tab',s,'',key);
const name=g=>g.status==='invited'?t('邀請'):g.host?t('主持人'):t('玩家');
const chapter=g=>h`${phase(g.phase)} · ${t('場景')} ${g.chapter} · ${t('輪次')} ${g.round}`;
const point=(x,y)=>String.fromCharCode(65+x)+(y+1);

export function header(s,voice,work=false) {
  const g=s.game;
  return h`<div class="shell row">${tool('back',t('返回'))}
    <div class="grow"><small class="cap">WARMTH TABLE</small><h1>${work?t('模組工坊'):g?.title||t('好友戰役')}</h1></div>
    ${g && !finished(g) && tool('voice',t('語音房'),'voice',voice?.call?'lit':'')}
    ${s.me && !work && tool('refresh',t('重新整理'))}
  </div>`;
}
export function tabs(g,key) {
  const opts=[['party',t('隊伍')],['table',t('桌面')],['clues',t('線索')],['log',t('紀錄')]];
  if (g.host) opts.push(['director',t('主持')]);
  return h`<div class="shell row">${opts.map(([k,text])=>h`<button type="button" data-act="tab" data-id="${k}" aria-current="${key===k?'page':'false'}">${icon(k)}${text}</button>`)}</div>`;
}
function gameRow(item) {
  const {game,blocked,host,status}=item;
  return h`<article class="panel listItem">
    ${blocked?h`<h3>${t('成員權限有變動')}</h3>${hint(t('目前無法讀取這場戰役。請檢查好友或封鎖設定。'))}
      ${host?btn('roster',t('管理成員'),'',game):btn('leave',t('退出戰役'),'warn',game)}`:
    h`<div class="line">${badge(name(item))}<small>${phase(item.phase)} · ${item.count}/8</small></div>
      <h3>${item.title}</h3><p>${item.by} · ${rules(item.rules)}</p>
      <div class="line"><small>${time(item.at)}</small>
      ${status==='invited'?h`<div class="row">${btn('leave',t('婉拒'),'quiet',game)}${btn('join',t('加入'),'primary',game)}</div>`:
      btn('open',item.phase==='finished'?t('回顧'):t('進入'),'soft',game)}</div>`}
    </article>`;
}
export function lobby(s) {
  const guest=!s.me;
  return h`<section class="hero">
    <div class="cap">WARMTH TABLE  /  TRPG</div>
    <h2>${guest?t('今晚，誰來說故事？'):t('一起開一場冒險')}</h2>
    <p>${guest?t('從一本模組開始，邀請好友，在同一張地圖上探索。'):s.me.name+' · '+t('每次行動都會儲存在戰役中。')}</p>
    <div class="row">${guest?btn('connect',t('連接好友戰役'),'primary'):btn('new',h`${icon('new')}${t('建立戰役')}`,'primary')}</div>
  </section>
  ${guest?h`<div class="panel"><h2>${t('邀請制 · 最多 8 人')}</h2>
    ${hint(t('從餘溫登入雲端帳號，沿用好友名片。第一次連接會以目前的暱稱與頭像建立名片。加入戰役不會開啟麥克風或 AI。'))}</div>`:
    h`${title(t('我的戰役與邀請'),s.list.length)}
      ${s.list.length?h`<div class="cards">${s.list.map(gameRow)}</div>`:h`<article class="panel">${hint(t('還沒有戰役。建立一場，或請好友從隊伍邀請你。'))}</article>`}
      ${s.before && btn('older',t('更早的戰役'))}`}
  <section class="cards">
    ${btn('workshop',h`${icon('craft')}<span><b>${t('模組工坊')}</b><small>${t('編寫場景、人物與分支 · 可離線使用')}</small></span>`,'portal')}
    ${btn('modules',h`${icon('director')}<span><b>${t('模組商城')}</b><small>${t('探索授權故事與投稿')}</small></span>`,'portal')}
    ${btn('club',h`${icon('log')}<span><b>${t('跑團大廳')}</b><small>${t('單機冒險、角色卡冊與書庫')}</small></span>`,'portal')}
  </section>`;
}
export function newGame(modules) {
  return h`<form data-form="create">
    ${label(t('戰役名稱'),input('title'))}
    ${label(t('模組'),select('story',modules.map((m,i)=>[i,m.title]),0))}
    <div id="blurb">${blurb(modules[0])}</div>
    ${label(t('檢定規則'),select('rules',['warmth','beacon'].map(k=>[k,rules(k)]),'warmth'))}
    ${ruleInfo()}
    ${hint(t('會將這份全年齡模組上傳到私人戰役，主持人能看到完整內容。請只使用有權分享的故事。'))}
    ${submit(t('建立戰役'))}</form>`;
}
export const blurb=m=>m?h`<p>${m.blurb||m.hook}</p><small>${m.author} · ${m.players.join('–')} · ${m.minutes.join('–')} min</small>`:'';
function ruleInfo() {
  return h`<details data-fold="rules"><summary>${t('規則速查')}</summary>
    <p>${t('餘溫')} · 2d6 + ${t('屬性')}　≥10 ${t('成功')}　7–9 ${t('有代價')}</p>
    <p>${t('燈塔')} · d20 + 2 × ${t('屬性')}　≥15 ${t('成功')}　9–14 ${t('有代價')}</p>
    ${hint(t('其餘未通過。原骰全為最大值必定成功，全為 1 必定未通過。只有伺服器會擲骰與更新數值。'))}
    ${hint(t('調查、檢定、休息或交棒會換人。每輪到你可移動一次，直橫合計四格。每幕可休息一次，體力與心志各恢復兩點。'))}
    </details>`;
}
export function roster(people,g) {
  return h`<ul class="stack">${people.map(p=>h`<li class="line">
    <span>${p.name} ${p.me&&badge(t('我'))} ${p.host&&badge(t('主持人'))} ${p.status==='invited'&&badge(t('等待回覆'))}</span>
    ${g.host&&!p.host&&!p.me&&btn('kick',p.status==='invited'?t('收回邀請'):t('移出'),'quiet',p.pid)}
  </li>`)}</ul>`;
}
function meters(c) {
  return h`<div class="meters">
    <span>${t('體力')} ${c.hp} / ${c.maxHp}<meter min="0" max="${c.maxHp}" value="${c.hp}"></meter></span>
    <span>${t('心志')} ${c.mind} / ${c.maxMind}<meter min="0" max="${c.maxMind}" value="${c.mind}"></meter></span>
  </div>`;
}
function character(c,g) {
  return h`<div class="panel pawn ${g.turn===c.seat?'active':''}">
    <div class="row"><span class="token" data-n="${c.seat}">${c.seat}</span>
      <div class="grow"><h3>${c.name} ${c.ai&&badge('AI')}</h3><small>${c.title} · ${c.ownerName} ${c.mine&&t('我')}</small></div>
      ${g.phase==='lobby'&&c.mine&&btn('drop',t('收回'),'quiet',c.seat)}</div>
    ${meters(c)}
    <div class="line stats">${attrs.map(k=>h`<span>${attr(k)} ${sign(c.attrs[k])}</span>`)}</div>
  </div>`;
}
const allowAI=()=>t('全員同意後，成員可將公開角色卡、當前場景、已揭露線索與同意期間的演出交給各自選擇的模型。場外聊天與私人筆記不會傳給模型。主持人可另選擇提供主持資料。成員異動後須重新授權。');
export function party(g) {
  const pending=g.people.some(p=>p.status==='invited');
  return h`<section class="panel">
    <div class="line">${badge(phase(g.phase))}<small>${rules(g.rules)} · v${g.rev}</small></div>
    <h2>${g.module}</h2><p class="reading">${g.hook}</p>${ruleInfo()}
    ${ready(g)&&g.host&&h`<div class="row">${btn('invite',t('邀請好友'),'soft')}
      ${btn(g.phase==='paused'?'resume':'start',g.phase==='paused'?t('繼續戰役'):t('開始戰役'),'primary','',pending||!g.cards.length)}</div>
      ${(pending||!g.cards.length)&&hint(pending?t('等待好友回覆，或先收回邀請。'):t('至少加入一張角色卡才能開始。'))}`}
    ${active(g)&&go('table',t('前往桌面'))}
  </section>
  <div class="line"><h2>${t('角色卡')} · ${g.cards.length}/8</h2>${ready(g)&&g.cards.length<8&&btn('card',t('加入角色卡'),'primary')}</div>
  <section class="cards">${g.cards.map(c=>character(c,g))}</section>
  <div class="split"><section class="panel">${title(t('團員'),g.people.length+'/8')}
    ${roster(g.people,g)}
    ${!g.host&&btn('leave',t('退出戰役'),'warn',g.game)}
  </section><section class="panel">${title(t('模型授權'),g.readyAI?t('全員已授權'):t('尚未開放'))}
    ${hint(allowAI())}
    ${(!finished(g)||g.consent)&&btn('consent',g.consent?t('撤回我的授權'):t('同意本團使用 AI'),g.consent?'warn':'soft')}
  </section></div>`;
}
export function cardForm(cards,actors) {
  return h`<form data-form="card">
    ${label(t('角色來源'),select('source',[['manual',t('自行填寫')],...cards.map((c,i)=>['card-'+i,t('角色卡冊')+' · '+c.name]),...actors.map((c,i)=>['actor-'+i,t('餘溫角色')+' · '+c.name])],'manual'))}
    ${label(t('操控方式'),select('kind',[['human',t('真人')],['ai',t('AI 玩家')]],'human'))}
    <div class="pair">${label(t('名字'),input('name',24))}${label(t('身分'),input('title',24,'',false))}</div>
    <div class="quad">${attrs.map((k,i)=>label(attr(k),select(k,[-1,0,1,2].map(n=>[n,sign(n)]),i<3?1:0)))}</div>
    ${hint(t('總和最多 3 點，只能有一項負值。每人一張真人卡、兩張 AI 卡。'))}
    ${hint(t('團員可見名字、身分、屬性與操控者。角色設定留在本機，請在每次演出前確認。'))}
    ${submit(t('加入角色卡'))}
  </form>`;
}

export const voiceBody=voice=>{
  if (!voice?.call) return h`<p>${t('只有本團成員能加入，瀏覽器將請求麥克風。')}</p>
    <p>${t('預設允許直連，對方可能得知你的網路位址。使用中繼時，服務商會看見你的網路位址。')}</p>
    <label class="tick"><input type="checkbox" data-voice-relay autocomplete="off">${t('這次僅使用中繼，無法使用時不直連')}</label>
    ${hint(t('離開、切到背景或成員異動會中斷語音，需要再次加入。聲音不會存進戰役。'))}
    ${btn('enterVoice',t('開啟麥克風並加入'),'primary')}`;
  const peers=[...voice.peers.values()];
  return h`<p>${voice.call.pending?t('正在加入…'):voice.muted?t('已靜音'):t('麥克風開啟中')}</p>
    ${voice.call.only&&hint(t('僅使用中繼'))}
    ${!peers.length&&!voice.call.pending&&hint(t('目前只有你在語音房。'))}
    <ul class="stack">${peers.map(p=>h`<li class="line"><b>${p.name}</b>
      <small>${p.noPath?t('找不到語音路徑，請切換網路後重新加入。'):p.failed?t('無法連線，請重新加入'):p.blocked?t('等待播放'):p.pc.connectionState==='connected'||p.pc.iceConnectionState==='connected'?(p.path==='relay'?t('已連線 · 中繼'):p.path==='direct'?t('已連線 · 直連'):t('已連線')):t('正在連線…')}</small></li>`)}</ul>
    <div class="row">${peers.some(p=>p.blocked)&&btn('audio',t('播放語音'))}
      ${!voice.call.pending&&btn('mute',voice.muted?t('取消靜音'):t('靜音'))}
      ${btn('leaveVoice',t('離開語音'),'warn')}</div>`;
};
export function turnControls(g) {
  const c=current(g);
  if (!active(g)||!c) return '';
  return h`<section class="panel">
    <div class="line"><h2>${t('輪到')} · ${c.name}</h2>${badge(c.mine?t('你的回合'):c.ownerName)}</div>
    ${meters(c)}
    ${c.mine&&h`<div class="row">
      ${c.ai?btn('perform',t('AI 玩家演出'),'primary',c.seat,!g.readyAI):btn('act',t('描述行動'),'primary',c.seat)}
      ${btn('check',t('檢定'))}
      ${btn('rest',t('休息'),'',c.seat,c.hp===c.maxHp&&c.mind===c.maxMind)}
      ${btn('pass',t('交棒'),'',c.seat)}
    </div>${c.ai&&!g.readyAI&&hint(t('AI 演出需全員授權，仍可手動調查或交棒。'))}`}
    ${ruleInfo()}
  </section>`;
}
function map(g,mode) {
  const c=current(g);
  const marker=g.board.marker,atlas=g.board.atlas,paths=routes(g,c);
  const can=canMove(g);
  const flag=mode==='marker'&&g.host&&active(g);
  const spots=g.scene.spots.filter(p=>p.at&&!p.used);
  const cells=Array.from({length:96},(_,i)=>{
    const x=i%12,y=Math.floor(i/12),at=point(x,y);
    const pawn=g.cards.find(p=>p.x===x&&p.y===y);
    const marked=marker?.x===x&&marker?.y===y;
    const objects=spots.filter(p=>site(p)===i),tile=atlas?.tiles[i],person=actorAt(g,i);
    const reachable=can&&!pawn&&(atlas?paths.has(i):Math.abs(c.x-x)+Math.abs(c.y-y)<=4);
    const name=[at,tile&&terrain(tile),pawn?.name,person?.name,...objects.map(o=>o.label),marked&&t('標記'),
      reachable&&t('移動'),paths.get(i)?.cost].filter(Boolean).join(' · ');
    return h`<button type="button" data-act="cell" data-id="${i}" data-tile="${tile}" tabindex="${i===(c?cellOf(c):0)?0:-1}" class="cell ${marked?'marked':''} ${reachable&&!flag?'reachable':''} ${objects.length?'spot':''}" aria-label="${name}" title="${name}">
      ${pawn?h`<span class="token ${pawn.seat===g.turn?'current':''}" data-n="${pawn.seat}">${pawn.seat}</span>`:objects.length?h`<b>${objects[0].i+1}</b>`:marked?'✧':person?'◆':tile&&tile!=='p'?symbols[tile]:''}
    </button>`;
  });
  return h`<section class="panel map">
    <div class="line"><h2>${t('戰術地圖')}</h2>${g.host&&active(g)&&btn('mark',flag?t('取消標記模式'):t('放置標記'),flag?'primary':'quiet')}</div>
    <div class="map-scroll"><div class="gridmap">${cells}</div></div>
    ${atlas&&h`${legend()}
      <div class="line"><small>${t('已探索')} ${96-atlas.tiles.split('?').length+1} / 96</small>
        ${btn('zoomGrid',t('切換格子大小'),'quiet')}</div>
      ${hint(t('每回合可移動一次，最多四點。坡地花兩點，平地與橋面各一點。只能調查同格或相鄰一格。'))}
      ${atlas.actors.map(a=>h`<small>◆ ${g.scene.npcs[a.i]?.name} · ${coord(a.cell)}</small>`)}`}
    <div class="row legends">${g.cards.map(p=>h`<span><span class="token" data-n="${p.seat}">${p.seat}</span> ${p.name} · ${point(p.x,p.y)}</span>`)}</div>
    ${hint(flag?t('選一格放下全團可見的標記。'):can?t('選取亮格移動。金色數字代表調查點，圓形數字代表角色。'):t('點選格子查看位置和調查點。'))}
    ${marker&&h`<small>${t('標記')} · ${point(marker.x,marker.y)}</small>`}
  </section>`;
}
export function cellInfo(g,i,mode) {
  const x=i%12,y=Math.floor(i/12),c=current(g);
  const actor=g.cards.find(p=>p.x===x&&p.y===y);
  const atlas=g.board.atlas,tile=atlas?.tiles[i],person=actorAt(g,i);
  const spots=g.scene.spots.filter(p=>site(p)===i);
  const route=routes(g,c).get(i);
  const move=!actor&&canMove(g)&&(atlas?!!route:Math.abs(c.x-x)+Math.abs(c.y-y)<=4);
  if(tile==='?')return hint(t('這格尚未探索。走到相鄰的格子可以揭開迷霧。'));
  return h`${atlas&&h`<div class="row"><b>${terrain(tile)}</b>
      ${!Number.isFinite(weight(tile))&&badge(t('無法通行'))}
      ${move&&badge(t('移動消耗')+' · '+route.cost+' / 4')}</div>
      ${move&&h`<p>${[coord(cellOf(c)),...route.path.map(coord)].join(' → ')}</p>`}
      ${person&&h`<p>◆ ${person.name} · ${person.role}</p>`}`}
    ${actor&&character(actor,g)}${spots.map(p=>h`<p>${p.label} ${p.used?t('已調查'):''}</p>`)}
    ${mode==='marker'&&g.host&&active(g)?btn('marker',t('放置標記'),'primary',i):
      h`${move&&btn('move',t('移動到此格'),'primary',i)}
        ${!actor&&!person&&!move&&!spots.length&&!atlas&&hint(t('這裡沒有角色或調查點。'))}
        ${c?.mine&&active(g)&&spots.filter(p=>!p.used&&near(g,p,c)).map(p=>btn('spot',t('調查')+' · '+p.label,'',p.i))}`}`;
}
export const cellName=i=>point(i%12,Math.floor(i/12));

function stage(g) {
  const sc=g.scene;
  return h`<article class="panel"><div class="line"><small>${chapter(g)}</small>${badge(rules(g.rules))}</div>
    <h2>${sc.name}</h2><p class="reading">${sc.read}</p>
    ${sc.npcs.length>0&&h`<details data-fold="npcs"><summary>${t('在場人物')} · ${sc.npcs.length}</summary>
      ${sc.npcs.map(n=>h`<h3>${n.name} · ${n.role}</h3><p>${n.look}</p>`)}</details>`}
    ${g.ending&&h`<h3>${g.ending.name}</h3><p class="reading">${g.ending.text}</p>`}
  </article>`;
}
function spots(g) {
  const play=current(g)?.mine&&active(g);
  return h`<section class="panel">
    <h2>${t('調查點')}</h2>
    ${g.scene.spots.length?g.scene.spots.map(p=>h`<div class="line">
      <span>${p.i+1} · ${p.label}${g.board.atlas&&p.at?' · '+coord(site(p)):''}</span>
      ${p.used?badge(t('已調查')):play&&!near(g,p,current(g))?badge(t('請先靠近')):play?btn('spot',p.attr?attr(p.attr)+' · '+t('調查'):t('調查'),'soft',p.i):badge(attr(p.attr)||t('未調查'))}
    </div>`):hint(g.board.atlas?t('目前看不到調查點。'):t('這一幕沒有調查點。'))}
    ${play&&hint(t('調查會結束你的回合。需要檢定時會自動擲骰。'))}
  </section>`;
}
function emptyStage() {
  return h`<div class="panel"><p>${t('開始戰役後會顯示場景、地圖與線索。')}</p>${go('party',t('回到隊伍'))}</div>`;
}
export function tabletop(g,mode) {
  if (!g.scene) return emptyStage();
  return h`<div class="split">
    <div class="stack">${stage(g)}${turnControls(g)}${spots(g)}</div>
    <div class="stack">${map(g,mode)}${actionBar(g)}${recent(g)}</div>
  </div>`;
}
const actionBar=g=>h`<div class="row">
  ${!finished(g)&&btn('say',t('場外聊天'),'soft')}
  ${active(g)&&btn('dice',t('自由擲骰'))}
  ${g.host&&active(g)&&btn('narrate',t('旁白'))}
  ${btn('note',t('私人筆記'))}
</div>`;
const recent=g=>h`<section class="panel">${title(t('最近動態'),go('log',t('全部')))}
  ${g.history.slice(-4).reverse().map(e=>eventRow(e,false))}</section>`;
export function diceForm() {
  return h`<form data-form="dice"><div class="pair">${label(t('數量'),select('count',[1,2,3,4,5,6,7,8].map(n=>[n,n]),1))}
    ${label(t('面數'),select('sides',[4,6,8,10,12,20,100].map(n=>[n,'d'+n]),6))}</div>
    ${hint(t('結果全團可見，不會消耗回合或改變數值。'))}${submit(t('擲骰'))}</form>`;
}
export function checks(g) {
  return h`<p>${t('選一項屬性檢定並結束回合。')}</p>
    <div class="pair">${attrs.map(k=>btn('roll',attr(k)+' '+sign(current(g).attrs[k]*(g.rules==='warmth'?1:2)),'soft',k))}</div>${ruleInfo()}`;
}

const pair=(a,b)=>'e'+Math.min(a,b)+'_'+Math.max(a,b);
export function clues(g,chosen) {
  if (!g.scene) return emptyStage();
  if (!g.clues.length) return h`<section class="panel"><h2>${t('線索板')}</h2>${hint(t('調查取得或主持人公開的線索會出現在這裡。'))}${go('table',t('前往桌面'))}</section>`;
  const i=g.clues[chosen]?chosen:0;
  const positions=g.clues.map((_,n)=>g.board['p'+n]||[14+24*(n%4),12+(Math.floor(n/4))*76/Math.max(1,Math.ceil(g.clues.length/4)-1)]);
  const point=([x,y])=>[6+x*.88,6+y*.88];
  const edges=[];
  const links=[];
  g.clues.forEach((_,a)=>g.clues.forEach((__,b)=>{
    if (a>=b || !g.board[pair(a,b)]) return;
    const [x,y]=point(positions[a]),[xx,yy]=point(positions[b]);
    edges.push(h`<line x1="${x}" y1="${y}" x2="${xx}" y2="${yy}" class="${a===i||b===i?'selected':''}"/>`);
    links.push(h`<li>${a+1} ─ ${b+1}</li>`);
  }));
  const [x,y]=positions[i];
  const can=active(g);
  return h`<div class="split"><section class="panel">${title(t('線索板'),g.clues.length)}
    <div class="pins" style="min-height:${Math.max(232,Math.ceil(g.clues.length/4)*48)}px">
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${edges}</svg>
      ${positions.map((pos,n)=>h`<button type="button" data-id="${n}" data-act="choose" style="left:${point(pos)[0]}%;top:${point(pos)[1]}%" aria-pressed="${n===i?'true':'false'}" aria-label="${n+1} · ${g.clues[n].name}">${n+1}</button>`)}
    </div>
    ${can&&hint(t('選一枚圖釘，再點空白處移動。所有團員會看到新的位置及連線。'))}
    ${links.length>0&&h`<ul class="row edges">${links}</ul>`}
    <div class="stack">${g.clues.map((item,n)=>btn('choose',(n+1)+' · '+item.name,n===i?'soft':'quiet',n))}</div>
  </section><section class="panel">
    <h2>${i+1} · ${g.clues[i].name}</h2>
    <p class="reading">${g.clues[i].text}</p>
    ${can&&h`<form data-form="pin">
      <input name="i" type="hidden" value="${i}">
      <div class="pair">${['x','y'].map((k,n)=>label(k.toUpperCase()+' (%)',h`<input name="${k}" type="number" required value="${n?y:x}" min="0" max="100">`))}</div>
      ${submit(t('更新位置'),'soft')}</form>
      ${g.clues.length>1 && h`<h3>${t('關聯線索')}</h3><div class="stack">
        ${g.clues.map((clue,j)=>j!==i&&btn('link',(g.board[pair(i,j)]?t('斷開'):t('連接'))+' · '+(j+1)+' '+clue.name,'',j))}
      </div>`}`}
  </section></div>`;
}

export function eventText(op) {
  return ({create:t('建立戰役'),join:t('加入戰役'),leave:t('退出戰役'),invite:t('邀請好友'),kick:t('移出成員或收回邀請'),
    consent:t('變更模型授權'),card:t('加入角色卡'),drop:t('收回角色卡'),start:t('開始戰役'),pause:t('休團'),resume:t('繼續戰役'),
    checkpoint:t('紀錄點'),say:t('場外聊天'),narrate:t('旁白'),npc:t('人物發言'),dice:t('自由擲骰'),travel:t('轉場'),finale:t('結局'),
    finish:t('結團'),reveal:t('公開線索'),marker:t('標記'),pin:t('移動圖釘'),link:t('關聯線索'),move:t('移動'),act:t('描述行動'),
    chart:t('調整戰術地圖'),spot:t('調查'),check:t('檢定'),rest:t('休息'),pass:t('交棒')})[op]||op;
}
const band=k=>({full:t('成功'),cost:t('有代價'),miss:t('未通過')})[k];
export function outcome(roll) {
  return h`<div class="roll"><b>${roll.attr?attr(roll.attr):'d'+roll.sides}</b>
    ${roll.dice.map(n=>h`<span>${n}</span>`)} ${roll.bonus?sign(roll.bonus):''} = <b>${roll.total}</b>
    ${roll.band&&badge((roll.crit||roll.fumble?'✦ ':'')+band(roll.band))}</div>`;
}
export function eventRow(e,report=true) {
  const c=e.entry;
  const name=[eventText(e.op),c.scene,c.name,c.label,c.clue].filter(Boolean).join(' · ');
  return h`<article class="event" data-rev="${e.rev}">
    <div class="line"><small>#${e.rev} · ${e.by} · ${time(e.at)}</small>
    ${report&&!e.mine&&btn('report',t('檢舉'),'quiet',e.rev)}</div>
    <h3>${c.ai&&badge('AI')} ${name} ${c.x!=null&&point(c.x,c.y)}
    ${c.i!=null&&'#'+(c.i+1)} ${c.j!=null&&((c.linked?' ─ ':' × ')+(c.j+1))}</h3>
    ${c.text&&h`<p class="reading">${c.text}</p>`}
    ${c.roll&&outcome(c.roll)}${c.dice&&outcome(c)}
    ${c.hp!=null&&h`<small>${t('體力')} ${sign(c.hp)} · ${t('心志')} ${sign(c.mind)}</small>`}
  </article>`;
}
export function journal(s,count) {
  const g=s.game;
  const shown=s.events.slice(-count).reverse();
  return h`${actionBar(g)}
    <div class="split journal"><section class="panel">${title(t('戰役紀錄'),'v'+g.rev)}
      ${shown.map(e=>eventRow(e))}
      ${(s.events.length>count||s.more)&&btn('history',t('更早的紀錄'))}
    </section><section class="panel">${title(t('戰役存檔'))}
      ${hint(t('進度隨行動儲存。紀錄點保留當時的公開場景、線索與角色卡，僅供回顧。'))}
      ${g.host&&g.scene&&!finished(g)&&btn('checkpoint',t('新增紀錄點'),'soft')}
      <div class="stack">${g.saves.map(save=>btn('save',h`<span>${save.label}<small>#${save.rev} · ${time(save.at)}</small></span>`,'portal',save.rev))}</div>
    </section></div>`;
}
export function snapshot(s) {
  const g=s.data;
  return h`<small>${time(s.at)} · #${s.rev}</small>${stage(g)}${frozen(g)}
    ${g.cards.map(c=>h`<h3>${c.seat} · ${c.name} · ${point(c.x,c.y)}</h3>${meters(c)}`)}
    ${g.clues.map(c=>h`<h3>${c.name}</h3><p>${c.text}</p>`)}
    <div class="row">${btn('archive',t('收藏到虛擬檔案'),'primary')}${btn('exportSave',t('匯出公開快照'))}
      ${g.board?.atlas&&btn('postcard',t('戰役紀念圖'),'soft')}</div>`;
}
export function director(g) {
  if (!g.host) return '';
  return h`<div class="split"><section class="panel"><h2>${t('主持人台')}</h2>
    <small>${chapter(g)}</small>
    <div class="row">${ready(g)&&go('party',t('組隊與開場'))}
      ${active(g)&&btn('pause',t('休團'),'soft')}
      ${g.scene&&!finished(g)&&btn('checkpoint',t('新增紀錄點'))}
      ${btn('secrets',t('查看主持資料'))}
      ${!finished(g)&&(g.atlasVersion===1?btn('atlas',t('編輯地圖'),'soft'):badge(t('戰術地形開發中')))}
    </div>
    ${active(g)&&h`<h3>${t('演出')}</h3>
      <div class="row">${btn('narrate',t('寫旁白'),'soft')}
        ${btn('perform',t('AI 主持人'),'primary',0,!g.readyAI)}
      </div>
      ${!g.readyAI&&hint(t('全員在隊伍頁同意後才能使用 AI。'))}
      ${g.scene.npcs.map((p,i)=>btn('npc',p.name+' · '+t('發言'),'',i))}
      ${hint(t('旁白不會自動擲骰、變更數值或公開線索。'))}`}
  </section><section class="panel">
    <h2>${t('故事走向')}</h2>
    ${active(g)?h`<p>${g.scene.name}</p>
      ${g.scene.exits.map(x=>btn('travel',x.label,'soft',x.i,!x.ready))}
      ${g.scene.finales.map(x=>btn('finale',t('結局')+' · '+x.label,'primary',x.i,!x.ready))}
      ${[...g.scene.exits,...g.scene.finales].some(x=>!x.ready)&&hint(t('尚未集齊線索的路線會保持鎖定。'))}
      <hr>${btn('finish',t('自訂結局並結團'),'warn')}`:hint(phase(g.phase))}
  </section></div>`;
}
export function secrets(g,d) {
  const scene=d.story.scenes.find(s=>s.id===d.scene);
  return h`${badge(t('僅限主持人'))}
    <h3>${t('故事真相')}</h3><p class="reading">${d.story.truth}</p>
    <h3>${scene?.name}</h3><p class="reading">${scene?.gm}</p>
    ${d.story.npcs.map(p=>h`<details><summary>${p.name} · ${p.role}</summary><p>${p.voice}</p><p>${p.secret}</p></details>`)}
    <h3>${t('線索')}</h3>${d.story.clues.map((c,i)=>h`<article class="event"><b>${c.name}</b><p>${c.text}</p>
      ${d.revealed.includes(c.id)?badge(t('已公開')):active(g)&&btn('reveal',t('公開給全團'),'soft',i)}</article>`)}
    <h3>${t('劇情節點')}</h3>${d.story.scenes.map(sc=>h`<details><summary>${sc.name}</summary>
      <p>${sc.gm}</p>${[...sc.exits,...sc.finale||[]].map(r=>h`<p>${r.label} → ${(r.to?d.story.scenes:d.story.endings).find(x=>x.id===(r.to||r.ending))?.name}
        ${r.need?.map(id=>badge(d.story.clues.find(c=>c.id===id)?.name))}</p>`)}
    </details>`)}`;
}
