// Private episode references in ANGEL FM. Never pass a listening record to
// a host, an external player or another room. All playback uses the normal
// player (including the user's voice mode, cost review and sleep timer).
(function () {
  'use strict';
  const AN=window.AN, esc=AN.esc;
  const tabNames={history:'續聽',marks:'書籤',later:'稍後播放',search:'搜尋'};
  const empty={
    history:'播過一段後，就能從這裡接著聽。',
    marks:'播放時按「加入書籤」，就能回到喜歡的那一段。',
    later:'在節目單按「稍後播放」，就能把整集放在這裡。'
  };
  const same=(a,b)=>a?.id===b?.id&&a?.at===b?.at;
  const ref=(sh,i=0)=>({id:sh.id,at:sh.at,i});
  const key=r=>' data-sid="'+esc(r.id)+'" data-at="'+Number(r.at)+'" data-i="'+Number(r.i)+'"';
  const act=(op,label,r,more='')=>'<button type="button" data-fm-op="'+op+'"'+(r?key(r):'')+more+'>'+esc(label)+'</button>';
  const put=(el,html)=>{if(el&&el.__shelf!==html){el.innerHTML=html;el.__shelf=html;}};
  AN.listenDesk=function(c,active,listen){
    const box=c.box, root=box.querySelector('[data-library]'), el=q=>root.querySelector(q);
    const url='/api/an/rooms/'+encodeURIComponent(c.id)+'/fm/';
    let data=null,tab='',limit=6,hits=[],query='',searchId=0,playId=0;
    let pending=Promise.resolve(),working=false,opening=false,confirm=false,looking=false;
    root.innerHTML='<div class="fm-heading"><h3>我的收聽</h3><button type="button" data-fm-op="privacy" aria-expanded="false">紀錄設定</button></div>'+
      '<div data-privacy hidden></div><div data-categories class="fm-categories" role="group" aria-label="收聽分類"></div>'+
      '<form data-find role="search" hidden><label>搜尋全部節目<input autocomplete="off" maxlength="100" type="search" placeholder="節目名、主持稿、歌名或歌手" required></label>'+
      '<button type="submit">搜尋</button></form><div data-listmsg role="status">讀取收聽紀錄…</div>'+
      '<div data-lineup-area hidden><button type="button" data-a="fm-lineup">預覽原創連播</button>'+
      '<div data-lineup-panel hidden></div></div><div data-hits></div>';
    function message(text){el('[data-listmsg]').textContent=text;}
    function safe(){return active()&&box.contains(root);}
    function items(){return tab==='search'?hits:data?.[tab]||[];}
    function later(r){
      const queued=data.later.some(x=>same(x,r));
      return act(queued?'remove':'later',queued?'移出稍後播放':'稍後播放',r,' aria-pressed="'+queued+'"');
    }
    function updateTools(){
      if(!data)return;
      const player=box.querySelector('[data-fm-tools]'), sh=c.show;
      if(player&&sh){
        const idx=ref(sh,Math.max(0,Math.min(c.i,sh.segs.length-1)));
        const marked=data.marks.some(x=>same(x,idx)&&x.i===idx.i);
        const next=data.later[data.later.findIndex(x=>same(x,sh))+1];
        put(player,(c.i>0?act('listen','上一段',ref(sh,c.i-1)):'')+
          act(marked?'unmark':'mark',marked?'移除書籤':'加入書籤',idx,' aria-pressed="'+marked+'"')+
          later(ref(sh))+(c.phase==='end'&&next&&!c.lineup?.running()?act('listen','接著聽 · '+next.title,next):''));
      }
      box.querySelectorAll('[data-fm-list-tools]').forEach(node=>{
        const r={id:node.dataset.sid,at:Number(node.dataset.at),i:0};
        const pos=data.history.find(x=>same(x,r));
        const resume=pos&&!pos.done&&pos.i>0?act('listen','續聽第 '+(pos.i+1)+' 段',pos):'';
        put(node,(pos?.done?'<small>已播完</small>':'')+resume+later(r));
      });
    }
    function card(r,index){
      const done=tab==='history'&&r.done;
      let controls=act('listen',done?'從頭播放':'從第 '+(r.i+1)+' 段聽',done?ref(r):r);
      if(tab==='marks')controls+=act('unmark','移除書籤',r);
      if(tab==='later'){
        const move=(op,label,x)=>x?act(op,label,r,' data-neighbour="'+esc(x.id)+'"'):'';
        controls+=move('up','往前',data.later[index-1])+move('down','往後',data.later[index+1]);
      }
      controls+=later(r);
      return '<article class="fm-bookmark"'+key(r)+'><small>'+
        (tab==='later'?(index+1)+' · ':'')+(r.kind==='story'?'深夜故事':r.kind==='special'?'原創配樂特輯':'電台節目')+' · '+esc(r.genLabel)+' · '+
        (done?'已播完':'第 '+(r.i+1)+' / '+r.parts+' 段')+'</small>'+
        '<strong>'+esc(r.title)+'</strong><p>'+esc(r.preview)+'</p>'+
        (r.song?'<small>♫ '+esc(r.song)+'</small>':'')+'<div class="fm-actions">'+controls+'</div></article>';
    }
    function draw(){
      if(!safe()||!data)return;
      put(el('[data-categories]'),Object.entries(tabNames).map(([k,label])=>
        act('tab',label+(k==='search'?'':' '+data[k].length),null,' data-tab="'+k+'" aria-pressed="'+(tab===k)+'"')).join(''));
      const privacy=el('[data-privacy]');
      put(privacy,'<p>只記在這個身分的電台。完整資料庫備份可能包含紀錄。續聽從該段開頭播放。只有按下「開始連播」才會自動換集。開關不影響手動書籤。</p>'+
        (confirm?'<p>清除這個電台全部播放進度和收聽時間？包含最近刪除的節目，會保留書籤和稍後播放。</p>'+
          act('cancel','取消')+act('clear','確定清除'):
          act('remember',data.remember?'暫停記錄進度':'恢復記錄進度')+act('confirm','清除收聽歷史')));
      el('[data-find]').hidden=tab!=='search';
      const rows=items();
      el('[data-lineup-area]').hidden=tab!=='later'||!rows.length;
      const hint=tab==='search'?(looking?'搜尋中…':!query?'輸入關鍵字，包含更早的節目。':
        '「'+query+'」找到 '+rows.length+' 集，每集列出第一個符合的段落。'):
        tab==='history'&&!data.remember?'進度記錄已暫停。':tab&&!rows.length?empty[tab]:'';
      put(el('[data-hits]'),(hint?'<p class="an-hint">'+esc(hint)+'</p>':'')+
        rows.slice(0,limit).map(card).join('')+(rows.length>limit?act('more','顯示更多'):''));
      updateTools();
    }
    function busy(){
      root.setAttribute('aria-busy',String(working||opening||looking));
      box.querySelectorAll('[data-fm-op]').forEach(b=>{
        if(['tab','more','privacy','cancel'].includes(b.dataset.fmOp))return;
        b.disabled=working||opening;
      });
    }
    function serial(work){
      pending=pending.then(async()=>{
        if(!safe())return;
        try{await work();}
        catch(e){if(safe())message('未能更新收聽紀錄。'+AN.why(e));}
      });
      return pending;
    }
    async function sync(){
      const state=await AN.api(url+'library');
      if(!safe())return;
      data=state;
      draw();busy();
    }
    function reload(){
      return serial(async()=>{
        try{await sync();if(safe())message('');}
        catch(e){
          if(!safe())return;
          message('收聽紀錄暫時無法讀取。'+AN.why(e));
          put(el('[data-hits]'),act('retry','重新讀取'));
        }
      });
    }
    function change(body){
      const recording=body.op==='progress';
      if(!recording){working=true;busy();}
      return serial(async()=>{
        if(!data||recording&&!data.remember)return;
        try{
          const state=await AN.api(url+'library',{...body,rev:data.rev});
          if(!safe())return;
          data=state;
          confirm=false;
          if(!recording){
            const notes={mark:'已加入書籤',unmark:'已移除書籤',later:'已加入稍後播放',remove:'已移出稍後播放',
              up:'已往前移',down:'已往後移',remember:data.remember?'已恢復記錄進度':'已暫停記錄進度',clear:'已清除收聽歷史'};
            message(notes[body.op]||'');
            AN.toast(notes[body.op]);
          }
          draw();
        }catch(e){
          if(!safe())return;
          if(e.status===409||e.status===404)await sync();
          if(!safe())return;
          const why=e.status===409?'清單有更新，請核對後再操作。':AN.why(e);
          message((recording?'這次進度沒有存下。':'沒有變更。')+why);
          if(!recording)AN.toast(why);
        }
      }).finally(()=>{if(!recording&&safe()){working=false;busy();}});
    }
    function markProgress(sh,i,done){
      if(!sh?.segs?.length||!safe())return;
      const pos=ref(sh,Math.min(i,sh.segs.length-1));
      change({...pos,op:'progress',done});
    }
    async function find(text){
      const n=++searchId;
      hits=[];query=text;limit=6;looking=true;message('');draw();busy();
      try{
        const result=await AN.api(url+'search',{text});
        if(n===searchId&&safe())hits=result.items;
      }catch(e){
        if(n===searchId&&safe()){query='';message('搜尋失敗。'+AN.why(e));}
      }finally{if(n===searchId&&safe()){looking=false;draw();busy();}}
    }
    async function start(r){
      const token=++playId,turn=c.tok;
      opening=true;busy();message('讀取節目…');
      try{
        const sh=await AN.api(url+'episode/'+encodeURIComponent(r.id));
        if(token!==playId||!safe())return;
        message('');
        if(!same(sh,r)||!sh.segs[r.i])throw Error('這一段有更新，請重開電台。');
        if(c.tok!==turn){message('播放器有變動，請再選一次。');return;}
        listen(sh,r.i);
      }catch(e){
        if(safe()){
          message('無法開啟這一集。'+AN.why(e));
          if(e.status===404)refresh();
        }
      }finally{if(token===playId&&safe()){opening=false;busy();}}
    }
    function click(e){
      const b=e.target.closest('[data-fm-op]');
      if(!b||b.disabled||!safe())return;
      const {fmOp:op,tab:key,sid,at,i,neighbour}=b.dataset;
      if(op==='retry')return reload();
      if(!data)return;
      if(op==='privacy'){
        const p=el('[data-privacy]');p.hidden=!p.hidden;
        b.setAttribute('aria-expanded',String(!p.hidden));confirm=false;
      }else if(op==='tab'){
        tab=tab===key?'':key;limit=6;
      }else if(op==='more')limit+=12;
      else if(op==='confirm'||op==='cancel')confirm=op==='confirm';
      else if(op==='clear')return change({op,confirm:true});
      else if(op==='remember')return change({op,on:!data.remember});
      else {
        const r={id:sid,at:Number(at),i:Number(i)};
        if(op==='listen')return start(r);
        return change({...r,op,neighbour});
      }
      draw();busy();
      if(tab==='search'&&op==='tab')el('[data-find] input').focus();
    }
    function refresh(){
      searchId++;hits=[];looking=false;
      if(query)find(query);
      else draw();
      reload();
    }
    el('[data-find]').addEventListener('submit',e=>{
      e.preventDefault();
      const text=el('[data-find] input').value.trim();
      if(text)find(text);
    });
    box.addEventListener('click',click);
    reload();
    return {progress:markProgress,tools:updateTools,refresh,dispose(){box.removeEventListener('click',click);}};
  };
})();
