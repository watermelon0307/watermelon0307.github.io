/* Per-character looks. No network asset loader or external tools. */
(function (root) {
  'use strict';
  const W=root.WOS,A=root.YWAvatars;
  const t=k=>root.WarmthI18n.t('looks.'+k);
  const fail=(code='lookChanged')=>{ throw Object.assign(new Error(code),{code}); };
  const safe=c=>!!(c?.id&&c.kind!=='npc'&&!c.data?.sandbox&&!c.data?.blocked&&
    (!c.data?.blockedMe||c.data.blockedMe.until&&c.data.blockedMe.until<=Date.now()));
  async function photo(file) {
    if (!file || file.size>8*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type))fail('lookImage');
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();
      img.src=url;
      await img.decode();
      const width=img.naturalWidth,height=img.naturalHeight;
      if (!width||!height||width*height>24000000)fail('lookImage');
      const scale=Math.min(1,1024/Math.max(width,height)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(width*scale)); c.height=Math.max(1,Math.round(height*scale));
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const blob=await new Promise(res=>c.toBlob(res,'image/png'));
      if (!blob||blob.size>3*1024*1024)fail('lookImage');
      return blob.arrayBuffer();
    } catch { fail('lookImage'); }
    finally { URL.revokeObjectURL(url); }
  }
  const issue=e=>t(['lookName','lookMissing','lookFull','lookChanged','lookImage'].includes(e?.code)?e.code:'lookStorage');
  function init({cid,actor,flush,apply,pause,toast,esc}) {
    const panel=document.createElement('dialog');
    panel.className='av-closet'; panel.setAttribute('aria-labelledby','walkin');
    document.querySelector('#avroot').append(panel);
    let epoch=0,sheet=0,url,preview,busy=false;
    function release() {
      sheet++;
      if (url) URL.revokeObjectURL(url);
      url=null;
      try { preview?.destroy(); } catch {}
      preview=null;
      panel.replaceChildren();
      pause(false);
    }
    const close=()=>{
      if (panel.open) panel.close();
      release();
    };
    const current=id=>W?.live && W.isCurrentProfile() && cid()===id && safe(actor());
    async function verify(id,version) {
      const raw=await W.api('/api/characters');
      const fresh=(raw?.characters||raw).find(c=>c?.id===id);
      if (sheet!==version || !current(id)||!safe(fresh)||fresh.name!==actor().name||fresh.createdAt!==actor().createdAt)fail();
    }
    const btn=(what,label,css='av-ghost',id='')=>
      `<button type="button" class="${css}" data-look="${what}" data-look-id="${esc(id)}">${esc(label)}</button>`;
    async function render(box) {
      const gen=++epoch,id=cid();
      if (!current(id)) {box.replaceChildren(); return;}
      box.textContent=t('loading');
      try {
        const shelf=await A.looks(id);
        if (gen!==epoch || !current(id) || !box.isConnected)return;
        const list=shelf.items.map(item=>`<li>
          <div><strong>${esc(item.name)}</strong><small>${esc(item.kind==='portrait'?t('portrait'):item.kind==='vrm'?'VRM':'Live2D')}</small></div>
          ${btn('preview',t('preview'),'av-chip',item.id)}
          ${btn('remove',t('remove'),'av-chip',item.id)}</li>`).join('');
        box.innerHTML=`<div class="av-h"><b>${t('title')}</b><span>${shelf.items.length} / 24</span></div>
          <div class="av-panel"><p class="av-note">${t('hint')}</p>
            <div class="av-btns${A.binding(id)?'':' one'}">
              ${A.binding(id)?btn('capture',t('capture'),'av-btn'):''}
              ${btn('portrait',t('import'))}</div>
            ${list?' <ul>'+list+'</ul>':''}
            ${btn('studio',t('studio'))}
          </div>`;
        box.onclick=ev=>{
          const b=ev.target.closest('[data-look]');
          if (!b||busy||gen!==epoch||!current(id))return;
          if (!flush())return;
          const action=b.dataset.look,item=shelf.items.find(it=>it.id===b.dataset.lookId);
          if (action==='studio') { W.go('Stage.html',b); return; }
          show(action,id,shelf.rev,item);
        };
      } catch (e) {
        if (gen===epoch&&box.isConnected) {
          box.innerHTML=`<p class="av-note" role="alert">${issue(e)}</p>${btn('retry',t('retry'))}`;
          box.onclick=()=>render(box);
        }
      }
    }
    function show(action,id,rev,item) {
      close();
      const version=sheet,expected=JSON.stringify(A.binding(id));
      const check=()=>panel.open&&sheet===version&&current(id);
      const view=action==='preview',remove=action==='remove',upload=action==='portrait';
      const needName=!(view||remove);
      const label=remove?'remove':view?'apply':'save';
      const allow=!view||item.kind!=='portrait';
      panel.innerHTML=`<form>
        <h2 id="walkin">${item?esc(item.name):t(upload?'import':'capture')}</h2>
        ${view?'<div class="av-costume"></div>':''}
        ${needName?' <label>'+t('name')+'<input required type="text" name="title" maxlength="36" autocomplete="off"></label>':''}
        ${upload?' <input required type="file" name="image" accept="image/png,image/jpeg,image/webp" aria-label="'+t('import')+'">':''}
        <p class="av-note">${t(remove?'removeNote':upload?'rights':view?allow?'applyNote':'onlyStage':'saveNote')}</p>
        <p role="alert"></p>
        ${allow?'<button class="av-btn" type="submit">'+t(label)+'</button>':''}
        ${btn('close',t('close'))}
      </form>`;
      const form=panel.querySelector('form'),confirm=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
      panel.querySelector('[data-look=close]').onclick=close;
      form.onsubmit=async e=>{
        e.preventDefault();
        if (busy||!check()||!confirm||confirm.disabled)return;
        busy=true; confirm.disabled=true; error.textContent=t('loading');
        try {
          const params={expected,id:item?.id,name:form.elements.title?.value};
          if (upload)params.portrait=await photo(form.elements.image.files[0]);
          await verify(id,version);
          if (view) await A.wearLook(id,item.id,expected,check);
          else await A.changeLook(id,rev,action,params,check);
          if (check()) {
            close();
            if (view)apply();
            else if (document.querySelector('#avlooks'))render(document.querySelector('#avlooks'));
            toast(t(view?'applied':remove?'removed':'saved'));
          }
        } catch (e) { if (check()) error.textContent=issue(e); }
        finally { busy=false; confirm.disabled=false; }
      };
      panel.showModal();
      if (!view)return;
      pause(true);
      if (confirm)confirm.disabled=true;
      const surface=panel.querySelector('.av-costume');
      surface.textContent=t('loading');
      verify(id,version).then(()=>A.look(id,item.id)).then(entry=>{
        if (!check())return;
        if (entry.portrait) {
          const img=new Image(); img.alt=item.name;
          img.src=url=URL.createObjectURL(entry.portrait);
          surface.replaceChildren(img);
        } else {
          const fr=document.createElement('iframe');
          fr.title=item.name;
          fr.onload=async()=>{
            if(!check())return;
            try {
              preview=fr.contentWindow.YWAvatarStage;
              const ok=await preview.open(entry.cfg.model,entry.cfg,{charId:id});
              if (ok&&check())confirm.disabled=false;
              else if (check())error.textContent=t('lookPreview');
            } catch { if (check()) error.textContent=t('lookPreview'); }
          };
          fr.src='avatar-stage.html?mode=preview'; surface.replaceChildren(fr);
        }
      }).catch(e=>{ if (check())surface.textContent=issue(e); });
    }
    panel.oncancel=e=>{e.preventDefault(); close();};
    document.addEventListener('visibilitychange',()=>{if (document.hidden&&panel.open)close();});
    root.addEventListener('pagehide',close);
    return {render,close};
  }
  root.YWWardrobe={init};
})(window);
