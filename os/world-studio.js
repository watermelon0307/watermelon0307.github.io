import {registerMenu} from './context-menu.js'
import {tokens,positions,evaluate,insert,semanticScores} from './world-engine.js'
const $=s=>document.querySelector(s), main=$('main'), W=window.WOS
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const city=new URLSearchParams(location.search)
const uid=()=>W?.hostUUID?.()||crypto.randomUUID()
const colors=['#8ca9de','#c5b9e8','#a9cabb','#e9d5b9','#e6b9c3']
const categories='世界觀 人物 地理 人際關係 歷史 事件 道具 能力 世界線 秘密 語言習慣 防OOC 環境 組織 系統規則 劇情'.split(' ')
const types=['原創世界','動漫世界','平行世界','劇情世界']
const tabs=['基本設定','觸發規則','注入配置','進階設定','測試']
const entry=(title='新詞條',keys='',content='')=>({id:uid(),title,keys,content,category:categories[0],enabled:true,constant:false,whole:false,semantic:false,threshold:65,scan:4,prob:100,priority:50,order:0,position:1,depth:3,limit:2048,sticky:0,cooldown:0})
const book=title=>({id:uid(),title,type:types[0],enabled:false,entries:[]})
const templates = [
  ['新霓市・六區誌','原創世界',[
    ['六區生活圈','世界觀','','六區由霓虹中心、舊巷市集、瀾核、星港、地下灰線及海堤組成。市民依工作、課業與活動移動，各區有各自的生活節奏。'],
    ['霓虹中心','地理','霓虹中心,霓虹國際百貨','企業和百貨集中於此。午休時，辦公樓的玻璃連廊成為附近店員與上班族交換消息的地方。'],
    ['舊巷市集','地理','舊巷,薄荷咖啡館','舊巷保留小店與夜市。攤商透過地圖上手寫的標記指路，熟客也會替臨時離開的攤主照看攤位。'],
    ['瀾核記憶檔案館','地理','瀾核,記憶檔案館','研究者可在檔案館查閱經主人同意公開的城市記憶。副本保留來源和日期，互相矛盾的版本並排展示。'],
    ['星港演出','事件','星港,星港劇院,演唱會','星港劇院與演唱會場是兩個場地。散場後，人群先聚向臨海棧道，再沿指示牌分流到各處。'],
    ['地下灰線','地理','灰線,無名書庫','舊車站附近的無名書庫以書換書。捐書者可以留一頁借閱筆記，後來的人常循著筆跡重組一段故事。'],
    ['海堤觀測夜','事件','海堤,星海天文台','星海天文台有晴夜觀測活動。遇上厚雲時，志工改在室內用舊星圖講解當季星座。']
  ]],
  ['深海夢遊・潮汐檔案','原創世界',[
    ['海下的光','世界觀','','潮汐讓海底聚落的光線和聲音緩慢變化。居民用窗外光紋辨別時段，夜晚靠玻璃燈辨認回家的路。'],
    ['水母溫室','地理','水母溫室,溫室','水母形吊燈會隨室外流速逐盞亮起。管理員照看珊瑚苗，也替訪客收好怕潮的紙本。'],
    ['低潮回聲','事件','低潮,回聲','最低潮時，觀景窗能聽到同一段旋律的多個回聲。值夜員按順序記錄聲音，下一班再比對日期。'],
    ['借光契約','系統規則','借光,玻璃燈','借出的玻璃燈要在下一次漲潮前歸還。每盞燈刻著原主選的一個地名，可作為造訪那裡的線索。']
  ]],
  ['蒸氣夢境・雲端車站','平行世界',[
    ['整點靠站','世界觀','','浮島列車只能在相鄰浮島高度相同時靠站。站務員用彩旗報時，居民把等待的時間留給茶館與工坊。'],
    ['玻璃穹頂','地理','穹頂,氣象台','穹頂氣象台用玻璃管觀察風向。孩子們用不同顏色的紙帶記錄每一班穿過雲層的列車。'],
    ['無編號行李','劇情','行李,月台','整修時找到一件無編號行李。車站公告徵集線索，希望找到願意辨認內頁手繪路線的旅客。']
  ]],
  ['薔薇夜宴・月庭紀事','劇情世界',[
    ['月庭的邀請','世界觀','','月庭每季舉行一次夜宴。入場者可以用筆名交換信件，每人只需要回答一次由主人提出的問題。'],
    ['花園座次','地理','月庭,薔薇園','花園座位依花期排列。賓客可選擇靠近盛開的花，也能把一個空位留給期待登門的人。'],
    ['缺頁的節目單','劇情','節目單,序曲','今晚的節目單少了一頁，樂師手上留有序曲。循著園丁的工作紀錄可以找出最後翻閱節目單的人。']
  ]]
]
let data,chars=[],conversations=[],b,e,folder='',q='',tab=0,pane='list',view='edit',test='今天想去新霓市的星港看演唱會。',speaker='',serial=0
let simulation={},future=null,round=1,latestHits=null,selectedCase=null,simDream=''
// 夢境的世界線（2026-12-17）：詞條可以綁到某一條夢（dream＝夢的 id）或某一種世界（dreamKind＝夢的 world.tpl）。
// 夢的存檔在這台裝置（外殼的 YWDream，localStorage），詞條在資料庫：這裡只讀夢的清單，夢刪掉了照實寫「這條線已刪除」，詞條和綁定都留著。
const NOKIND=['custom','ai']
function dreamStore(){try{const Y=window.top?.YWDream;return Y&&typeof Y.load==='function'?Y:null}catch{return null}}
function dreamLines(){
  const Y=dreamStore()
  if(!Y)return null
  const pick=(d,arc)=>({id:String(d.id),cid:String(d.cid),cname:String(d.cname||''),name:String(d.world?.name||'平行世界').slice(0,24),tpl:String(d.world?.tpl||''),arc,linked:Y.linked?.(d)===true})
  try{
    const live=Y.load().dreams.map(d=>pick(d,false))
    let arc=[]
    try{arc=Y.loadArchive().dreams.map(d=>pick(d,true))}catch{}
    return live.concat(arc)
  }catch{return null}
}
const kindName=k=>{try{return window.top?.YWDream?.KINDS?.[k]||k}catch{return k}}
const kinds=()=>{try{const K=window.top?.YWDream?.KINDS||{};return Object.keys(K).filter(k=>!NOKIND.includes(k)).map(k=>[k,K[k]])}catch{return []}}
const charName=id=>chars.find(c=>c.id===id)?.name||''
// 這個詞條綁的是哪一條／哪一種：{text, state:'line'|'arc'|'kind'|'gone'|'unknown'}；沒綁＝null
function dreamBind(x,lines=dreamLines()){
  if(typeof x.dream==='string'&&x.dream){
    const nm=x.dreamName?'「'+x.dreamName+'」':'一條世界線'
    if(!lines)return {text:'夢境'+nm+'（讀不到夢境的存檔）',state:'unknown'}
    const l=lines.find(y=>y.id===x.dream)
    if(!l)return {text:'這條線已刪除・原本是'+nm,state:'gone'}
    if(!l.linked)return {text:'夢境「'+l.name+'」（原角色已變動，只供回看）',state:'past'}
    return {text:'夢境「'+l.name+'」'+(l.arc?'（已封存）':''),state:l.arc?'arc':'line'}
  }
  if(typeof x.dreamKind==='string'&&x.dreamKind)return {text:'每一條「'+kindName(x.dreamKind)+'」夢境',state:'kind'}
  return null
}
function dreamField(){
  const lines=dreamLines(),who=e.character||b.character||''
  const mine=lines?lines.filter(l=>l.linked&&(!who||l.cid===who)):[]
  const cur=typeof e.dream==='string'&&e.dream?'id:'+e.dream:typeof e.dreamKind==='string'&&e.dreamKind?'kind:'+e.dreamKind:''
  const bind=dreamBind(e,lines)
  const groups=new Map()
  for(const l of mine){
    const k=l.cid
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(l)
  }
  let html=opt('','不綁（照舊用在聊天、群聊；夢境不帶）',cur)
  if(cur.startsWith('id:')&&bind&&bind.state!=='line'&&bind.state!=='arc')html+=opt(cur,bind.text+' · 保留綁定，不會套用到任何夢',cur)
  for(const [cid,list] of groups)html+=`<optgroup label="${esc((charName(cid)||list[0].cname||'角色')+' 的世界線')}">${list.map(l=>opt('id:'+l.id,l.name+(kindName(l.tpl)&&l.tpl?'（'+kindName(l.tpl)+'）':'')+(l.arc?' · 已封存':''),cur)).join('')}</optgroup>`
  const ks=kinds()
  if(ks.length)html+=`<optgroup label="這一種世界的每一條夢">${ks.map(([k,n])=>opt('kind:'+k,'每一條「'+n+'」夢境',cur)).join('')}</optgroup>`
  if(cur.startsWith('kind:')&&!ks.some(([k])=>'kind:'+k===cur))html+=opt(cur,'「'+kindName(e.dreamKind)+'」夢境',cur)
  const note=!lines?'<p class="fine" role="status">讀不到夢境的存檔：請從餘溫主畫面打開世界書，才列得出你的世界線。</p>'
    :bind?.state==='past'?'<p class="fine" role="status">這場夢只供回看。原本的綁定會保留，無法套用到新角色。</p>'
    :bind?.state==='gone'?'<p class="fine" role="status">這條線已刪除（或不在這台裝置上）。詞條和綁定都還在，只是不會套用到任何夢；可以改綁別條或選「不綁」。</p>'
    :!mine.length?'<p class="fine">'+(who?esc(charName(who)||'這位角色')+'還沒有夢境的世界線。':'還沒有夢境的世界線。')+'可以先綁「這一種世界」，之後開的那種夢都會帶。</p>':''
  return `<label>只用在夢境的世界線<select id="dreambind" style="min-height:44px">${html}</select></label>${note}<p class="fine">綁了之後，這個詞條只在那條世界線（或那一種世界的每一條夢）裡、符合觸發條件時帶給 TA；主線聊天、群聊和別條世界線都不會帶。不綁＝照舊只用在聊天和群聊，夢境不帶。分支是另一條線，不會跟著帶。</p>`
}
function setDreamBind(value){
  const target=value.startsWith('id:')&&(dreamLines()||[]).find(y=>y.id===value.slice(3))
  if(value.startsWith('id:')&&!target?.linked){render();status('原角色或夢境已變動，請重新選擇。',true);return false}
  for(const k of ['dream','dreamKind','dreamName','dreamCid'])delete e[k]
  if(value.startsWith('id:')){
    const id=value.slice(3),l=target
    e.dream=id
    if(l){e.dreamName=l.name;e.dreamCid=l.cid}
  }else if(value.startsWith('kind:'))e.dreamKind=value.slice(5)
}
function dreamSimField(){
  const lines=dreamLines()
  if(!lines)return ''
  const who=speaker||b.character||''
  const mine=lines.filter(l=>l.linked&&!l.arc&&(!who||l.cid===who))
  return `<label>模擬夢境的世界線<select id="dreamsim" style="min-height:44px">${opt('','不是夢境（主線聊天）',simDream)}${mine.map(l=>opt('id:'+l.id+'|'+l.tpl,(charName(l.cid)||l.cname)+' · '+l.name,simDream)).join('')}${kinds().map(([k,n])=>opt('kind:'+k,'任一條「'+n+'」夢境',simDream)).join('')}</select></label>`
}
function simCtx(v=simDream){
  if(!v||typeof v!=='string')return null
  if(v.startsWith('kind:'))return {id:'',kind:v.slice(5)}
  const [id,tpl]=v.slice(3).split('|')
  const line=(dreamLines()||[]).find(l=>l.id===id&&l.linked&&!l.arc)
  if(!line||line.tpl!==(tpl||''))throw Error('原角色或夢境已變動，請重新選擇世界線。')
  return {id,kind:line.tpl}
}
function resetSimulation(){simulation={};future=null;round=1;selectedCase=null;latestHits=null}
const status=(text,bad=false)=>{$('#status').textContent=text;$('#status').classList.toggle('fail',bad)}
const owner=W?.draftOwner?.()
const current=()=>W?.isCurrentProfile?.()!==false && W?.draftOwner?.()===owner
let dirty=false,pending,timer
function change(){
  dirty=true
  status('尚未儲存')
  clearTimeout(timer)
  timer=setTimeout(flush,360)
}
async function flush(){
  clearTimeout(timer)
  timer=null
  if(pending)return pending
  pending=(async()=>{
    while(dirty){
      dirty=false
      try{
        status('正在儲存到本機')
        if(!current())throw Error('已切換帳號，請重新開啟世界書。')
        const result=await W.api('/api/world-studio',{method:'PUT',body:data})
        data.revision=result.revision
      }catch(err){dirty=true;status(err.message,true);return false}
    }
    status('已儲存')
    $('#status').title='本機儲存成功，雲端進度請見同步狀態'
    return true
  })()
  try{return await pending}finally{pending=null}
}
const btn=(action,label,cl='',i='')=>`<button data-action="${action}" data-i="${i}" class="${cl}">${label}</button>`
const opt=(value,label,current)=>`<option value="${esc(value)}" ${String(current)===String(value)?'selected':''}>${esc(label)}</option>`
function field(k,label,kind='text',obj=e){
  const v=obj[k]??(k==='threshold'?65:''),attr=`data-field="${k}" data-owner="${obj===b?'book':obj===data?'data':'entry'}"`
  if(kind==='check')return `<label><input type="checkbox" ${attr} ${v?'checked':''}>${label}</label>`
  let html
  if(Array.isArray(kind))html=`<select ${attr}>${kind.map(x=>opt(x,x,v)).join('')}</select>`
  else if(kind==='area')html=`<textarea ${attr}>${esc(v)}</textarea>`
  else if(kind==='conversation')html=`<select ${attr}>${opt('','不限對話',v)}${conversations.map(c=>opt(c.id,c.title||'未命名對話',v)).join('')}${v&&!conversations.some(c=>c.id===v)?opt(v,'原對話無法使用 · 保持限制',v):''}</select>`
  else if(kind==='char')html=`<select ${attr}>${opt('','不限定角色',v)}${chars.map(c=>opt(c.id,c.name,v)).join('')}${v&&!chars.some(c=>c.id===v)?opt(v,'角色不存在 · 禁止載入',v):''}</select>`
  else html=`<input ${attr} type="${typeof kind==='number'?'number" min="'+(k==='threshold'?35:0)+'" max="'+kind:kind}" value="${esc(v)}">`
  return `<label>${label}${html}</label>`
}
const search=()=>`<input type="search" id="query" aria-label="搜尋" placeholder="搜尋${b?'詞條、標籤或內容':'世界書或分類'}" value="${esc(q)}">`
const match=(...values)=>values.join(' ').toLowerCase().includes(q.trim().toLowerCase())
function cards(){
  return data.books.map((x,i)=>match(x.title,x.type,x.description)?btn('open',`<small>VOL. ${String(i+1).padStart(2,'0')}　·　${esc(x.type)}</small><h2>${esc(x.title)}</h2>${x.entries.filter(r=>!r.deleted).length} 個詞條　·　${x.enabled?'● 已啟用':'○ 草稿／停用'}`,'card',i).replace('class="card"',`class="card" style="--tint:${colors[i%5]}"`):'').join('')||'<p>沒有符合的世界書。</p>'
}
function library(){
  return `<div class="library"><div class="hero"><small>YOUR UNIVERSE　 /　世界書</small><h1>World Library</h1>每個世界，都有自己的故事。<p class="fine">${data.books.length} 本世界書　·　${data.books.reduce((n,x)=>n+x.entries.filter(r=>!r.deleted).length,0)} 個詞條</p></div>
  <div class="bar">${btn('create','＋ 新建世界書','primary')}${btn('templates','世界觀範本')}${btn('import','匯入 JSON／長文')}${btn('legacy','角色舊詞條')}${search()}</div>
  <nav>${['全部',...types].map((x,i)=>btn('filter',x,'',i)).join('')}</nav>
  <div class="cards">${cards()}</div>
  <p class="fine">新建與匯入的書預設停用。請先檢查內容、設定角色，再到世界設定啟用。未綁定的書會套用到所有角色。</p></div>`
}
function list(){
  const lines=b.entries.some(x=>x.dream)?dreamLines():null
  return b.entries.map((x,i)=>{
    if(!match(x.title,x.content,x.tags,x.keys)||(folder==='回收站'?!x.deleted:x.deleted||folder&&folder!==x.category))return ''
    const bind=dreamBind(x,lines)
    return btn('edit',`<b style="--tint:${colors[categories.indexOf(x.category)%5]}">${esc(x.title)}</b><small>${!x.enabled?'停用':x.constant?'常駐':x.regex?'正則':'動態'} · ${tokens(x.content)} T${bind?' · '+esc(bind.text):''}</small>`,'item '+(x===e?'selected':''),i)
  }).join('')||'<p class="fine">這裡還沒有詞條。</p>'
}
function editor(){
  if(view==='settings')return `<small>WORLD OVERVIEW</small><h2>世界設定</h2>${field('title','書名','text',b)}${field('type','分類',types,b)}${field('description','簡介（不注入）','text',b)}${field('character','綁定角色','char',b)}${field('conversation','限定對話或分支','conversation',b)}${field('enabled','啟用這本書','check',b)}<p class="fine">角色和對話限制同時生效。兩者留空時，所有對話都能使用本書。遞迴觸發只在本書內進行。</p><h3>目前情境</h3><p class="fine">以下狀態只影響本書的檢索，不會修改遊戲存檔。</p>${city.has('place')?btn('scene','帶入新霓市當前場景'):''}<div class="fields">${field('line','世界線','text',b)}${field('chapter','章節',9999,b)}${field('weather','天氣','text',b)}${field('time','遊戲時間','time',b)}${field('place','所在地','text',b)}</div>${field('budget','所有工作室世界書共用預算 · T',[1024,2048,4096,8192],data)}${btn('drop','刪除整本書')}`
  if(tab===4)return `<small>TRIGGER PLAYGROUND</small><h2>觸發測試</h2><label>模擬發言角色<select id="speaker">${opt('','未指定',speaker)}${chars.map(c=>opt(c.id,c.name,speaker)).join('')}</select></label>${dreamSimField()}<label>測試對話（每行一則，角色訊息以 AI: 開頭）<textarea id="sample">${esc(test)}</textarea></label>${field('budget','工作室共用預算 · T',[1024,2048,4096,8192],data)}<div class="bar">${btn('advance','模擬下一輪')}${btn('reset','重置輪數')}</div><div id="results" aria-live="polite"></div><h3>回歸案例</h3><div class="bar">${btn('save-case','儲存本輪案例')}${(data.testCases||[]).some(c=>c.book===b.id)?btn('batch-cases','測試本書所有案例'):''}${(data.testCases||[]).filter(c=>c.book===b.id).map(c=>btn('run-case',esc(c.name),'',esc(c.id))).join('')}${selectedCase?btn('delete-case','刪除所選案例'):''}</div><div id="batch-results" aria-live="polite"></div>`
  if(!e)return '<p>選擇或新增詞條開始編輯。</p>'
  if(e.deleted)return esc(e.title)+'　'+btn('restore','復原詞條')
  const fields=[
    field('title','詞條名稱')+field('category','分類',categories)+field('keys',e.regex?'正則表達式':'主要觸發詞（逗號分隔）')+field('content','注入內容','area')+field('constant','常駐載入','check')+field('tags','標籤')+field('note','管理備註（不注入）'),
    field('keys','主要觸發詞或單一正則')+field('regex','使用正則表達式','check')+field('sensitive','區分大小寫','check')+field('whole','英文與數字須完整匹配（含全形）','check')+field('semantic','本機語義觸發','check')+field('threshold','相似度門檻 %（35–100）',100)+'<p class="fine">只比對主要觸發詞的近義概念。開啟完整匹配後，Ann 不會命中 Anna。正則、完整匹配和區分大小寫會停用語義觸發。預設門檻為 65%。</p>'+field('secondary','次級詞')+field('logic','次級邏輯',['AND ANY','AND ALL','NOT ANY','NOT ALL'])+field('exclude','排除詞')+field('source','掃描來源',['全部','使用者','AI'])+field('scan','最近訊息數',40)+field('prob','觸發機率 %',100),
    `<label>插入位置<select data-field="position">${positions.map((x,i)=>opt(i,x,e.position)).join('')}</select></label>`+field('depth','指定深度（往前幾則）',40)+field('priority','優先級',999)+field('order','同位置排序',999)+field('limit','詞條上限 · T',8192)+'<p class="fine">按優先級分配預算，超限整條略過。只作為對話背景資料。</p>',
    field('character','限定角色','char')+field('line','限定世界線')+dreamField()+field('chapter','最低章節',9999)+field('weather','限定天氣')+field('after','時間不早於','time')+field('place','限定所在地')+field('conditional','符合狀態即可觸發（免主詞）','check')+field('sticky','持續輪數（含首輪）',100)+field('cooldown','冷卻輪數',100)+field('group','互斥組')+field('recursive','內容可再觸發其他詞條','check')+field('noIncoming','拒絕遞迴觸發','check')+`<small>ID · ${esc(e.id)}</small>`
  ]
  return `<div class="bar"><small>ENTRY EDITOR ${e.imported?'· 匯入資料，命中時暫停模型工具':''}</small>${field('enabled','啟用詞條','check')}</div>${fields[tab]}<div class="bar">${btn('save','儲存','primary')}${btn('trash','移至回收站')}<small id="count">${tokens(e.content)} T 預估</small></div>`
}
function render(){
  serial++
  if(!b){main.innerHTML=library();return}
  const folders=['全部詞條',...new Set(b.entries.filter(x=>!x.deleted).map(x=>x.category)),'回收站']
  main.innerHTML=`<div class="bar"><h2>${esc(b.title)}　<small style="display:inline">${b.enabled?'已啟用':'尚未啟用'}</small></h2>${btn('home','書庫')}${btn('settings','世界設定')}${btn('export','匯出')}${btn('new','＋ 詞條','primary')}</div>
  <nav class="mobile">${btn('tree','分類')}${btn('list','詞條')}${btn('test','測試')}</nav>
  <div class="workspace"><aside class="${pane==='tree'?'open':''}"><small>EXPLORER</small>${folders.map((x,i)=>btn('folder',esc(x),folder===(i?x:'')?'selected':'',i)).join('')}${btn('test','◇ 觸發測試')}</aside>
  <section class="${pane==='list'?'open':''}">${search()}<div id="items">${list()}</div></section>
  <article class="${pane==='detail'?'open':''}">${view==='edit'?`<nav>${tabs.map((x,i)=>btn('tab',x,i===tab?'selected':'',i)).join('')}</nav>`:''}${editor()}</article></div>`
  if($('#sample'))preview()
  main.scrollTop=0
}
function sampleMessages(sample){
  return sample.split('\n').map(text=>({text:text.replace(/^AI[:：]/,''),source:/^AI[:：]/.test(text)?'AI':'使用者'}))
}
function evaluateSample(messages,character,state,seed,dream=simCtx()){
  // 模擬夢境：跟夢境真的問的一樣，沒有對話範圍（限定了對話的書在夢裡不帶）
  return evaluate({budget:data.budget,books:[{...b,enabled:true}]},dream?{character,dream,messages,debug:true}:{character,conversation:b.conversation,messages,debug:true},state,seed)
}
function compareHits(expected,actual){
  if(expected.length===actual.length && expected.every((id,i)=>actual[i]===id))return '命中結果相符'
  const labels=new Map(b.entries.filter(entry=>!entry.deleted).map(entry=>[entry.id,entry.title||'未命名詞條']))
  const before=new Set(expected),after=new Set(actual)
  const changes=[]
  for(const [heading,list,other] of [['新增',actual,before],['缺少',expected,after]]){
    const ids=list.filter(id=>!other.has(id))
    if(ids.length)changes.push(heading+' '+ids.length+' 項（'+ids.slice(0,5).map(id=>labels.get(id)||'詞條已移除').join('、')+(ids.length>5?'…':'')+'）')
  }
  return '命中結果已改變 · '+(changes.join(' · ')||'注入順序改變')
}
async function runCases(button){
  const version=serial, panel=$('#batch-results'), cases=data.testCases.filter(c=>c.book===b.id)
  button.disabled=true
  panel.textContent=''
  try{
    for(const item of cases){
      const row=document.createElement('p')
      panel.appendChild(row)
      row.textContent=item.name+' · 測試中'
      try{
        const result=await evaluateSample(sampleMessages(item.test),item.speaker,item.state,item.round,simCtx(item.dream))
        const hits=result.active.map(r=>r.id)
        row.textContent=item.name+' · '+compareHits(item.hits,hits)
      }catch(err){row.textContent=item.name+' · '+err.message}
      if(serial!==version || !panel.isConnected){panel.textContent='案例已變動，請重新測試';return}
    }
  }finally{button.disabled=false}
}
async function preview(){
  const id=++serial
  future=null
  latestHits=null
  const messages=sampleMessages(test)
  try{
    const result=await evaluateSample(messages,speaker,simulation,round)
    if(id!==serial)return
    future=result.next
    const {active,rows,used,budget}=result
    latestHits=active.map(row=>row.id)
    const comparison=selectedCase?esc(compareHits(selectedCase.hits,latestHits)):''
    const prompt=messages.map(m=>({role:m.source==='AI'?'assistant':'user',content:m.text}))
    insert(prompt,active)
    const warnings=result.warnings.map(w=>`<p role="status">關鍵詞過度觸發警告 · 「${esc(w.word)}」符合 ${w.count} 條候選，建議加入次級條件。</p>`).join('')
    const scores=semanticScores(rows,b.entries,messages,window.YWVecMem)
    const trace=r=>`<small>${r.threshold!=null?'觸發分數 '+r.similarity.toFixed(3)+' ／ 門檻 '+r.threshold.toFixed(2)+' · ':''}語義匹配 ${scores.has(r.id)?scores.get(r.id).toFixed(3):"未評分"} · 優先級 ${r.priority} · ${r.level?'遞迴第 '+r.level+' 層':'直接判定'}${r.matched.length?' · 命中詞：'+esc(r.matched.join('、')):''}</small><small>持續 ${r.remaining} → ${r.nextLeft} 輪 · 冷卻 ${r.cooling} → ${r.nextCool} 輪</small>`
    $('#results').innerHTML=`<small>${comparison?esc(selectedCase.name)+' · '+comparison+' · ':''}本書${b.enabled?"":"（模擬啟用）"} · 第 ${round} 輪 · ${active.length} / ${rows.length} 命中</small><progress max="${budget}" value="${used}"></progress>預估 ${used} / ${budget} T<small>開啟語義觸發時，觸發分數會比對主要詞與訊息。語義匹配另外顯示整條內容的相似度，僅供參考，不影響注入。</small>${warnings}${rows.map(r=>`<div class="row ${r.cost?'hit':''}"><b>${esc(r.title)}</b><small>${esc(r.reason)} · ${r.cost} T</small>${trace(r)}</div>`).join('')}<details><summary>對話與注入預覽</summary><pre>${esc(JSON.stringify(prompt,null,2))}</pre></details>`
  }catch(err){if(id===serial)$('#results').textContent=err.message}
}
function open(x,settings=false){
  resetSimulation()
  b=x;e=b?.entries.find(r=>!r.deleted);folder=q='';tab=0;view=settings?'settings':'edit';pane=settings?'detail':'list';speaker=b?.character||''
}
function add(x){data.books.push(x);open(x,true);change()}
function exportBook(){
  const a=document.createElement('a')
  const {conversation,...shared}=b
  a.href=URL.createObjectURL(new Blob([JSON.stringify({...shared,format:'warmth-world-1'},null,2)],{type:'application/json'}))
  a.download=b.title+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function draft(src,name){
  const raw=src.data?.character_book||src.character_book||src
  const rows=Array.isArray(raw)?raw:Object.values(raw.entries||{})
  if(!rows.length||rows.length>10000)throw Error('找不到可匯入的詞條，或超過一萬條')
  const x=book(String(raw.title||raw.name||name))
  const native=raw.format==='warmth-world-1'
  if(native){
    for(const k of ['character','line','weather','time','place'])x[k]=String(raw[k]||'')
    x.chapter=Number(raw.chapter)||0
    x.description=String(raw.description||'')
    if(types.includes(raw.type))x.type=raw.type
  }
  x.entries=rows.map(r=>{
    if(typeof r?.content!=='string')throw Error('有詞條缺少文字內容')
    const item=entry(String(r.title||r.comment||r.name||r.content.slice(0,16)),String(r.keys||r.key||r.keywords||''),r.content)
    if(native){
      for(const key of ['secondary','exclude','logic','source','group','note','tags','character','line','weather','after','place'])item[key]=String(r[key]??'')
      for(const key of ['dream','dreamKind','dreamName','dreamCid'])if(typeof r[key]==='string'&&r[key])item[key]=r[key].slice(0,80)
      for(const key of ['chapter','priority','order','position','depth','limit','scan','prob','sticky','cooldown','threshold'])if(Number.isFinite(r[key]))item[key]=r[key]
      for(const key of ['conditional','sensitive','whole','recursive','noIncoming','deleted','regex','semantic'])item[key]=r[key]===true
      if(categories.includes(r.category))item.category=r.category
    }
    item.imported=true
    item.constant=r.constant===true
    item.enabled=native&&r.enabled===true
    return item
  })
  if(confirm(`匯入「${x.title}」的 ${rows.length} 條設定為停用草稿？${native?'':'外部格式只提取名稱、內容、主詞與常駐標記。每一條都需重新確認權限並啟用。'}`)){
    add(x);render()
  }
}
$('#file').onchange=async ev=>{
  const f=ev.target.files[0];ev.target.value=''
  if(!f)return
  try{
    if(f.size>5000000)throw Error('檔案請控制在 5 MB 內')
    const text=await f.text()
    draft(/\.json$/i.test(f.name)?JSON.parse(text):text.split(/\n\s*\n|\n(?=#)/).filter(x=>x.trim()).flatMap(x=>x.match(/[\s\S]{1,800}/gu).map(content=>({content,keys:content.split('\n')[0].replace(/^#+\s*/,'').slice(0,12)}))),f.name)
  }catch(err){alert(err.message)}
}
async function legacy(){
  const id=prompt('輸入角色編號，查看現有角色與共用設定\n'+chars.map((x,i)=>(i+1)+'　'+x.name).join('\n'))
  const ch=chars[Number(id)-1]
  if(!ch)return
  const entries=await W.api('/api/characters/'+encodeURIComponent(ch.id)+'/lore')
  main.innerHTML=`<div class="library">${btn('home','返回書庫')}<h2>${esc(ch.name)} · 舊版世界書</h2><p>舊設定仍由原角色頁管理，使用原本的觸發與預算。</p>${entries.map(x=>`<section><small>${x.characterId?'角色':'共用'} · ${x.enabled?'啟用':'停用'}</small><b>${esc(x.title)}</b><p>${esc(x.content)}</p></section>`).join('')||'尚無設定'}</div>`
}
main.onclick=async ev=>{
  const target=ev.target.closest('button')
  if(!target)return
  const {action,i}=target.dataset
  try{
    switch(action){
      case 'save-case': {
        if(!future||!latestHits){status('請等待本輪測試完成',true);return}
        const name=prompt('案例名稱')?.trim()
        if(!name)return
        selectedCase={id:uid(),book:b.id,name,test,speaker,round,state:simulation,hits:latestHits}
        if(simDream)selectedCase.dream=simDream
        ;(data.testCases??=[]).push(selectedCase)
        change()
        break
      }
      case 'batch-cases':await runCases(target);return
      case 'run-case': {
        const saved=(data.testCases||[]).find(c=>c.id===i&&c.book===b.id)
        if(!saved)return
        selectedCase=saved
        test=saved.test;speaker=saved.speaker;round=saved.round;simulation=saved.state;simDream=saved.dream||''
        break
      }
      case 'delete-case':
        if(!selectedCase||!confirm('刪除「'+selectedCase.name+'」案例？'))return
        data.testCases=data.testCases.filter(c=>c!==selectedCase)
        selectedCase=null;change();break
      case 'retry-load':await loadStudio();return
      case 'advance':if(future){simulation=future;round++;selectedCase=null;render()}return
      case 'reset':resetSimulation();render();return
      case 'templates':
        main.innerHTML=`<div class="library"><div class="bar"><h2>世界觀範本</h2>${btn('home','返回書庫')}</div><p>選擇範本即可建立一份停用的草稿。</p><div class="cards">${templates.map(([title,type,entries],index)=>btn('copy-template',`<h2>${title}</h2><small>${type} · ${entries.length} 條設定</small>`,'card',index)).join('')}</div></div>`
        return
      case 'copy-template': {
        const [title,type,entries]=templates[Number(i)]
        const copy={...book(title),type}
        copy.entries=entries.map(([name,category,keys,content])=>({
          ...entry(name,keys,content),category,constant:!keys,priority:keys?50:100
        }))
        add(copy)
        break
      }
      case 'create':add(book('未命名世界'));break
      case 'legacy':await legacy();return
      case 'filter':q=i==='0'?'':types[i-1];break
      case 'open':open(data.books[i]);break
      case 'home':open(null);break
      case 'scene':for(const k of ['place','weather','time'])b[k]=city.get(k)||'';change();break
      case 'settings':view='settings';pane='detail';break
      case 'new':
        e=entry();if(categories.includes(folder))e.category=folder
        folder=q='';b.entries.unshift(e);change();tab=0;view='edit';pane='detail';break
      case 'folder':folder=i==='0'?'':target.textContent;q='';pane='list';break
      case 'edit':e=b.entries[i];view='edit';tab=0;pane='detail';break
      case 'tab':tab=Number(i);break
      case 'test':view='edit';tab=4;pane='detail';break
      case 'list':case 'tree':pane=action;break
      case 'save':await flush();break
      case 'import':$('#file').click();return
      case 'export':exportBook();return
      case 'restore':case 'trash':
        e.deleted=action==='trash';folder='';pane='list';change();break
      case 'drop':
        if(!confirm('永久刪除整本「'+b.title+'」和所有詞條？'))return
        if(data.testCases)data.testCases=data.testCases.filter(c=>c.book!==b.id);
        data.books.splice(data.books.indexOf(b),1);open(null);change();break
    }
    render()
  }catch(err){alert(err.message)}
}
let debounce
main.oninput=ev=>{
  const el=ev.target,{field:k,owner}=el.dataset
  if(el.id==='query'){q=el.value;if(b)$('#items').innerHTML=list();else $('.cards').innerHTML=cards();return}
  if(el.id==='sample'){test=el.value;selectedCase=null}
  if(el.id==='speaker'){speaker=el.value;resetSimulation()}
  if(el.id==='dreamsim'){simDream=el.value;resetSimulation()}
  if(el.id==='dreambind'&&e){
    resetSimulation()
    if(setDreamBind(el.value)===false)return
    if($('#items'))$('#items').innerHTML=list()
    change()
    render()
    return
  }
  if(k){
    resetSimulation()
    const obj=owner==='book'?b:owner==='data'?data:e
    obj[k]=el.type==='checkbox'?el.checked:el.type==='number'?Math.max(k==='threshold'?35:0,Math.min(Number(el.max),Math.floor(Number(el.value)))):['position','budget'].includes(k)?Number(el.value):el.value
    if(owner==='book'){
      $('.bar h2').innerHTML=esc(b.title)+'　<small style="display:inline">'+(b.enabled?'已啟用':'尚未啟用')+'</small>'
      speaker=b.character||''
    }
    if($('#count'))$('#count').textContent=tokens(e.content)+' T 預估'
    if($('#items')&&owner==='entry'&&['title','content','constant','enabled'].includes(k))$('#items').innerHTML=list()
    change()
    if(k==='category'||k==='regex')render()
  }
  if($('#sample')){future=null;serial++;clearTimeout(debounce);debounce=setTimeout(()=>{if($('#sample'))preview()},180)}
}
$('#mode').onclick=()=>$('#studio').classList.toggle('dark')
$('#studio').classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)
$('#back').onclick=async()=>{
  if(b){if(pane==='detail'&&matchMedia('(max-width:840px)').matches)pane='list';else open(null);render()}
  else if(!dirty&&!pending||await flush())W.back()
}
// A 360 ms save may still be queued when the app is parked. A failed
// checkpoint retains the editor. Only a new edit or an explicit save retries it.
function settle(){
  if(dirty && timer!=null && !pending)void flush()
}
document.addEventListener('wos:before-update',event=>{
  if(!dirty && !pending)return
  event.preventDefault()
  settle()
})
addEventListener('wos:park',settle)
addEventListener('pagehide',settle)
document.addEventListener('visibilitychange',()=>{if(document.hidden)settle()})
async function loadStudio(){
  main.textContent='正在讀取世界書…'
  try{
    if(!W.live)throw Error('請從餘溫主畫面的 App 資料庫開啟世界書。')
    ;[data,chars,conversations]=await Promise.all([W.api('/api/world-studio'),W.api('/api/characters?view=labels'),
      W.api('/api/conversations?view=labels').catch(()=>[])])
    if(!current())throw Error('已切換帳號，請重新開啟世界書。')
    if(!Array.isArray(conversations))conversations=[]
    if(!data.books.length&&!data.revision){
      const x=book('新霓市')
      x.entries=[{...entry('新霓市基礎世界觀','','新霓市由六大行政區組成，市民有各自的生活日程與職業。'),constant:true,priority:100},
        {...entry('星港娛樂區','星港','星港劇院臨海而建，演出結束時可沿棧道步行至車站。'),category:'地理',recursive:true},
        {...entry('星港劇院','星港劇院','劇院入口有一面展示歷年演出的照片牆。'),category:'地理'},
        {...entry('演唱會','演唱會,巡演','開場前半小時，廣場亮起引導觀眾入場的燈帶。'),category:'事件'}]
      data.books.push(x)
    }
    render()
  }catch(err){
    main.innerHTML='<p role="alert">'+esc(err.message)+'</p>'+btn('retry-load','重新載入')
  }
}
// 等書庫或重試按鈕真的出現，才回報給外殼。
const initialLoad=loadStudio()
W?.hold?.(initialLoad)
await initialLoad

registerMenu('[data-action="edit"].item',node=>{
  const item=b?.entries[node.dataset.i]
  if(!item)return []
  function update(fn){
    if(!b.entries.includes(item))return
    fn()
    resetSimulation()
    change()
    render()
  }
  if(item.deleted)return [{label:'還原詞條',run:()=>update(()=>{item.deleted=false})}]
  return [
    {icon:'✎',label:'編輯',shortcut:'Enter',run:()=>node.click()},
    {icon:'▣',label:'複製為停用草稿',run:()=>update(()=>{
      e={...structuredClone(item),id:uid(),title:item.title+'（副本）',enabled:false}
      b.entries.push(e)
      view='edit';tab=0;pane='detail'
    })},
    {label:item.enabled?'停用':'啟用',run:()=>update(()=>{item.enabled=!item.enabled})},
    window.WarmthFavorites.archiveAction({kind:'worldEntry',resourceId:item.id,bookId:b.id,
      charName:b.title || '世界書',text:item.title || '未命名詞條'},status,async()=>{
      if ((dirty || pending) && !await flush()) return false
      return node.isConnected && b?.entries.includes(item) && !item.deleted
    }),
    {label:'查看觸發紀錄',run:()=>showHits(item)},
    {label:'測試觸發',run:()=>{e=item;view='edit';tab=4;pane='detail';render()}},
    {label:'管理詞條',children:[{label:'移到回收站',confirm:'將「'+item.title+'」移到回收站？',
      run:()=>update(()=>{item.deleted=true;folder='';pane='list'})}]}
  ]
})

async function showHits(item){
  const dialog=W.ui.dialog('觸發紀錄')
  const owner=W.draftOwner()
  dialog.style.cssText='width:min(380px,88vw);max-height:80dvh;border:0;border-radius:16px;overflow:auto'
  dialog.innerHTML='<h2></h2><p>僅列出最近 200 筆聊天注入中的可見紀錄，不包含模擬測試。</p>'+W.ui.loading('讀取中…','hits')
  dialog.querySelector('h2').textContent=item.title+' · 觸發紀錄'
  W.ui.button(dialog,'關閉',()=>dialog.close())
  document.body.append(dialog)
  dialog.showModal()
  const out=dialog.querySelector('[role=status]')
  try{
    const rows=await W.api('/api/world-studio/hits?entry='+encodeURIComponent(item.id))
    if(!dialog.open || owner!==W.draftOwner())return dialog.close()
    out.textContent=rows.length?'':'尚無可見的聊天觸發紀錄'
    if(rows.length)W.ui.list(out,rows,(line,row)=>{
      line.textContent=new Date(row.at).toLocaleString()+' · '+positions[row.position]+' · 約 '+row.cost+' T'
    })
  }catch{out.textContent='無法取得觸發紀錄，請稍後再試。'}
}
