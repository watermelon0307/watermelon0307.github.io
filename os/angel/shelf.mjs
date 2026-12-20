// Cross-station view over the profile's own records. Keep filters, search
// terms and page cursors in this view only. Opening a result never plays it.
const endpoint='/api/an/fm/shelf';
const labels={continue:'接著聽',marks:'書籤',later:'稍後播放',search:'跨台搜尋'};
const kinds={all:'全部類型',user:'我自編',special:'原創配樂特輯',story:'深夜故事',radio:'主持節目'};
const hints={
  continue:'依最近收聽排序。已播完或暫停記錄進度的電台不會列在這裡。',
  marks:'每個書籤各列一段，依節目發布時間排序。',
  later:'按節目發布時間排列。要調整播放順序，請到該台的「我的收聽」。',
  search:'只搜尋目前身分的節目，每集顯示第一個符合的段落。'
};
const empty={
  continue:'還沒有可以接著聽的節目。',marks:'聽到喜歡的段落時，按「加入書籤」。',
  later:'在節目單按「稍後播放」，就能在這裡找到。',search:'找不到符合的節目。'
};
const pickOf=({room,roomAt,id,at,i})=>({room,roomAt,id,at,i});
const matches=(r,sh)=>sh?.id===r.id&&sh.room===r.room&&sh.at===r.at&&
  sh.title.startsWith(r.title)&&sh.segs?.length===r.parts&&sh.segs[r.i];
const node=(tag,text)=>{
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
};
export function mountShelf(root,{AN,open,profile}){
  let tab='continue',epoch=0,controller=null,dead=false,request=null;
  let cursor=null,extra=[],warned=false,seen=new Set(),rendered=0;
  root.innerHTML=`<div data-fm-tabs role="group" aria-label="跨台收聽分類"></div>
    <form role="search" hidden>
      <label>搜尋節目、電台、主持人、歌名或歌手
        <input autocomplete="off" type="search" maxlength="100" placeholder="也可以輸入記得的一句話" required>
      </label><button type="submit">搜尋</button>
    </form>
    <div data-fm-filter><label>節目類型<select></select></label>
      <button type="button" data-reload>重新整理</button></div>
    <p data-fm-help class="an-hint"></p>
    <p data-fm-result role="status"></p>
    <div data-fm-list></div>
    <button type="button" data-fm-more hidden>顯示更多</button>
    <p class="an-hint">選取後會前往電台。按下播放才會開始，搜尋不會使用模型。</p>`;
  const q=sel=>root.querySelector(sel);
  const tabs=q('[data-fm-tabs]'),kind=q('select'),status=q('[data-fm-result]');
  const list=q('[data-fm-list]'),form=q('form'),input=q('input'),more=q('[data-fm-more]');
  const active=()=>!dead&&profile()&&root.isConnected&&!root.hidden;
  const current=id=>id===epoch&&active();
  const reset=()=>{
    controller?.abort();
    controller=new AbortController();
    root.setAttribute('aria-busy','true');
    return ++epoch;
  };
  const done=()=>{root.setAttribute('aria-busy','false');controller=null;};
  const message=text=>{status.textContent=text+(warned?' 部分收聽紀錄無法辨識，已保留原資料。':'');};
  function card(r){
    const el=node('article','');
    const name=r.station+(r.presenter?' · '+r.presenter:'');
    el.append(node('small',name),node('strong',r.title));
    const type=[...new Set([kinds[r.kind],r.genLabel])].join(' · ');
    el.append(node('small',type+' · 第 '+(r.i+1)+' / '+r.parts+' 段'));
    if(r.preview)el.append(node('p',r.preview));
    if(r.song)el.append(node('span','♫ '+r.song));
    const button=node('button','開啟第 '+(r.i+1)+' 段');
    button.type='button';
    button.setAttribute('aria-label','開啟「'+r.title+'」第 '+(r.i+1)+' 段');
    button.onclick=async()=>{
      if(controller||!active())return;
      const id=reset();
      const body={...request,pick:pickOf(r)};
      button.disabled=true;
      message('正在核對節目…');
      try{
        const {show}=await AN.api(endpoint,body,'POST',controller.signal);
        if(!current(id))return;
        if(!matches(r,show))throw Error('節目已變更，請重新整理。');
        message('已選擇「'+r.title+'」第 '+(r.i+1)+' 段。');
        open(r.room,{body,show});
      }catch(e){
        if(current(id)){
          message('無法開啟，請重新整理。'+AN.why(e));
          if([403,404,409].includes(e.status)){
            list.replaceChildren();extra=[];rendered=0;cursor=null;more.hidden=true;
          }
          status.scrollIntoView({block:'nearest'});
        }
      }finally{
        button.disabled=false;
        if(current(id))done();
      }
    };
    el.append(button);
    list.append(el);
  }
  async function page(fresh){
    if(!active())return;
    const id=reset();
    if(fresh){
      cursor=null;extra=[];warned=false;seen.clear();rendered=0;
      list.replaceChildren();
      request={v:1,tab,kind:kind.value,text:tab==='search'?input.value.trim():''};
    }
    more.hidden=true;
    if(tab==='search'&&!request.text){
      message('請輸入關鍵字再搜尋。');done();return;
    }
    message('正在讀取…');
    try{
      // Eight cards at a time. Allow another action or cancellation after
      // each small SQLite page, even when most shows do not match.
      let budget=8;
      while(extra.length<8&&budget--&&(cursor||!rendered&&!extra.length)){
        const batch=await AN.api(endpoint,{...request,cursor},'POST',controller.signal);
        if(!current(id))return;
        warned||=batch.skipped;
        for(const item of batch.items){
          const key=JSON.stringify([item.room,item.roomAt,item.id,item.at,item.i]);
          if(!seen.has(key)){seen.add(key);extra.push(item);}
        }
        cursor=batch.next;
        if(!cursor||extra.length>=8)break;
        await new Promise(ok=>setTimeout(ok,0));
        if(!current(id))return;
      }
      if(!current(id))return;
      for(const item of extra.splice(0,8)){card(item);rendered++;}
      more.hidden=!cursor&&!extra.length;
      message(rendered?'已顯示 '+rendered+' 筆'+(more.hidden?'。':'，還能查看較早的節目。'):
        cursor?'這幾批沒有符合的節目，還能往前找。':empty[tab]);
    }catch(e){
      if(current(id))message('讀取失敗，請重新整理。'+AN.why(e));
    }finally{if(current(id))done();}
  }
  function choose(key){
    tab=key;
    for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.tab===tab));
    q('[data-fm-help]').textContent=hints[tab];
    form.hidden=tab!=='search';
    page(true);
    if(!form.hidden)input.focus();
  }
  for(const [key,text] of Object.entries(labels)){
    const button=node('button',text);
    button.type='button';
    button.dataset.tab=key;
    button.onclick=()=>choose(key);
    tabs.append(button);
  }
  for(const [key,text] of Object.entries(kinds)){
    const option=node('option',text);option.value=key;kind.append(option);
  }
  more.onclick=()=>{if(!controller)page(false);};
  q('[data-reload]').onclick=()=>page(true);
  kind.onchange=()=>page(true);
  form.onsubmit=e=>{e.preventDefault();input.blur();page(true);};
  const destroy=()=>{
    if(dead)return;
    dead=true;epoch++;controller?.abort();controller=null;
    observer.disconnect();off?.();root.replaceChildren();
    root.hidden=true;root.removeAttribute('aria-busy');
    root.previousElementSibling?.setAttribute('aria-expanded','false');
  };
  const observer=new MutationObserver(()=>{if(!root.isConnected||!profile())destroy();});
  observer.observe(AN.main||document.body,{childList:true,subtree:true});
  let off;
  off=AN.W?.onOwnerChange?.(destroy);
  choose(tab);
  // The entry is below the player cards. Bring the newly expanded controls
  // into this scroll pane without moving the outer app or starting playback.
  const pane=AN.main;
  if(pane?.contains(root)){
    const diff=root.parentElement.getBoundingClientRect().top-pane.getBoundingClientRect().top;
    if(diff>12)pane.scrollTop+=diff-8;
  }
  return {destroy};
}
