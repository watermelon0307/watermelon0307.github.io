/* Per-character looks. No network asset loader or external tools. */
(function (root) {
  'use strict';
  const W=root.WOS,A=root.YWAvatars;
  const t=k=>root.WarmthI18n.t('looks.'+k);
  const fail=(code='lookChanged')=>{ throw Object.assign(new Error(code),{code}); };
  const safe=c=>!!(c?.id&&c.kind!=='npc'&&c.canDress===true);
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
  const issue=e=>t(['lookName','lookMissing','lookFull','lookChanged','lookImage','usageChanged','usageFailed','lookUnchanged'].includes(e?.code)?e.code:'lookStorage');
  function init({cid,actor,flush,apply,pause,toast,esc}) {
    const panel=document.createElement('dialog');
    panel.className='av-closet'; panel.setAttribute('aria-labelledby','walkin');
    document.querySelector('#avroot').append(panel);
    let epoch=0,sheet=0,url,preview,busy=false,picker=null;
    // A native photo picker can background the browser. Retain the form
    // only during that choice, conceal it and check the same owner, role
    // and shelf again on return. Never save on resume.
    async function visibility(visible) {
      if (!panel.open)return;
      const pending=picker;
      if (!visible) {
        if (!document.hidden || !pending || (!pending.choosing && !pending.hidden) || busy)return close();
        pending.hidden=true;
        panel.style.visibility='hidden';
        return;
      }
      if (!pending?.hidden)return;
      const {id,rev,version}=pending;
      try {
        await verify(id,version);
        const shelf=await A.looks(id);
        if (pending!==picker || document.hidden)return;
        if (!current(id)||shelf.rev!==rev)fail();
        pending.hidden=false;
        panel.style.visibility='';
        pending.resume();
      } catch {
        if (pending===picker) {
          close();toast(t('lookChanged'));
          const box=document.querySelector('#avlooks');
          if (box)render(box);
        }
      }
    }
    function release() {
      sheet++;
      picker=null;panel.style.visibility='';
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
      const fresh=await W.api('/api/characters?view=avatar&who='+encodeURIComponent(id)).catch(()=>null);
      if (sheet!==version || !current(id)||!safe(fresh)||fresh.id!==id||fresh.name!==actor().name||fresh.createdAt!==actor().createdAt)fail();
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
        const bound=!!A.binding(id);
        const list=shelf.items.map(item=>`<li>
          <div><strong>${esc(item.name)}</strong><small>${esc(item.kind==='portrait'?t('portrait'):item.kind==='vrm'?'VRM':'Live2D')}</small></div>
          ${btn('preview',t('preview'),'av-chip',item.id)}
          ${btn('manage',t('manage'),'av-chip',item.id)}
          ${btn('remove',t('remove'),'av-chip',item.id)}</li>`).join('');
        box.innerHTML=`<div class="av-h"><b>${t('title')}</b><span>${shelf.items.length} / 24</span></div>
          <div class="av-panel"><p class="av-note">${t('hint')}</p>
            <div class="av-btns${bound?'':' one'}">
              ${bound?btn('capture',t('capture'),'av-btn'):''}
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
    // Stage projects store a stable costume id. Re-read visible references
    // on confirmation so the scope of an edit cannot silently expand.
    async function references(id,item) {
      const access=A.ticket(id);
      if (!access?.scope)fail();
      try {
        const data=await W.api('/api/core/stage/looks/usage',{body:{
          cid:id,look:item.id,roleStamp:access.scope
        }});
        if (!access.current())fail();
        if (data?.available===false)return {revision:null,text:t('privateCast')};
        if (!data?.available || !Number.isSafeInteger(data.total) || data.total<0 ||
            !Array.isArray(data.titles) || typeof data.revision!=='string')fail('usageFailed');
        const summary=[t('references')+' · '+data.total,...data.titles];
        if(data.total>data.titles.length)summary.push('…');
        return {revision:data.revision,text:summary.join('\n')};
      } catch (err) {
        fail(err?.status===409||err?.code==='lookChanged'?'lookChanged':'usageFailed');
      }
    }
    function manage(id,rev,item) {
      close();
      const version=sheet;
      const portrait=item.kind==='portrait',match=A.binding(id)?.kind===item.kind;
      panel.innerHTML=`<form>
        <h2 id="walkin">${esc(item.name)}</h2>
        ${btn('rename',t('rename'),'av-btn')}
        ${portrait||match ? btn('update',t(portrait?'changePhoto':'changeLook')) :
            '<p class="av-note">'+t('sameType')+'</p>'}
        ${item.previousAt ? btn('restore',t('previous'))+btn('forget',t('forget')) : ''}
        ${btn('close',t('close'))}
      </form>`;
      const menu=panel.querySelector('form');
      menu.onclick=ev=>{
        const op=ev.target.closest('[data-look]')?.dataset.look;
        if(!op || busy || version!==sheet)return;
        if (op==='close'||!current(id))return close();
        show(op,id,rev,item);
      };
      panel.showModal();
    }
    function show(action,id,rev,item,prior=false) {
      if (action==='manage')return manage(id,rev,item);
      close();
      const version=sheet,expected=JSON.stringify(A.binding(id));
      const check=()=>panel.open && sheet===version && current(id);
      const view=action==='preview',remove=action==='remove',rename=action==='rename';
      const replace=action==='update',restore=action==='restore',forget=action==='forget',link=action==='relink';
      const upload=action==='portrait'||(replace && item.kind==='portrait');
      const needName=rename||!item,needsPreview=view||restore||link||replace;
      const review=!!item && !view && !forget;
      const allow=!view || item.kind!=='portrait';
      const label=remove?'remove':view?'apply':restore?'restore':forget?'forget':link?'relink':
        replace?'changeConfirm':'save';
      const note=remove?'removeNote':rename?'renameNote':link?'relinkNote':forget?'forgetNote':
        restore?'restoreNote':replace?'changeNote':upload?'rights':view?allow?'applyNote':'onlyStage':'saveNote';
      const title=link?t(prior?'relinkOld':'relink'):restore?t('previous'):item?item.name:t(upload?'import':'capture');
      panel.innerHTML=`<form>
        <h2 id="walkin">${esc(title)}</h2>
        ${item&&title!==item.name?'<strong>'+esc(item.name)+'</strong>':''}
        ${needName?'<label>'+t('name')+'<input required type="text" name="title" maxlength="36" autocomplete="off"></label>':''}
        ${upload?'<input required type="file" name="image" accept="image/png,image/jpeg,image/webp" aria-label="'+t('import')+'">':''}
        ${link?'<label>'+t('pickModel')+'<select name="model" required disabled></select></label>':''}
        ${needsPreview?'<div class="av-costume"'+(link||upload?' hidden':'')+'></div>':''}
        <p class="av-note">${t(note)}${remove&&item.previousAt?' '+t('deleteBoth'):''}</p>
        ${review?'<p class="av-note av-refs" role="status">'+t('loading')+'</p>':''}
        <p role="alert"></p>
        ${allow?'<button class="av-btn" type="submit" disabled>'+t(label)+'</button>':''}
        ${btn('close',t('close'))}
      </form>`;
      const form=panel.querySelector('form'),confirm=form.querySelector('[type=submit]');
      const error=form.querySelector('[role=alert]'),surface=form.querySelector('.av-costume');
      const usage=form.querySelector('.av-refs'),modelSelect=form.elements.model;
      let invalid=false,checked=!review,ready=!needsPreview,reference,model,portrait,attempt=0;
      if (rename)form.elements.title.value=item.name;
      const sync=()=>{if(confirm)confirm.disabled=busy || invalid || !checked || !ready;};
      const discard=()=>{
        close();
        const target=document.querySelector('#avlooks');
        if (target)render(target);
      };
      const failClosed=err=>{
        if(!check())return;
        error.textContent=issue(err);
        if (!['lookChanged','usageFailed','usageChanged'].includes(err.code))return;
        invalid=true;
        sync();
        if(!form.querySelector('[data-look=reload]')){
          error.insertAdjacentHTML('afterend',btn('reload',t('reload')));
          form.querySelector('[data-look=reload]').onclick=discard;
        }
      };
      form.querySelector('[data-look=close]').onclick=close;
      form.onsubmit=async e=>{
        e.preventDefault();
        if (busy||document.hidden||picker?.hidden||!check()||!confirm||confirm.disabled)return;
        busy=true; sync(); error.textContent=t('loading');
        for (const field of form.querySelectorAll('input,select')) field.disabled=true;
        try {
          const params={expected,id:item?.id,name:form.elements.title?.value,model,previous:prior};
          if (upload)params.portrait=replace?portrait:await photo(form.elements.image.files[0]);
          await verify(id,version);
          if (review && (await references(id,item)).revision!==reference)fail('usageChanged');
          if (!check())return;
          if (view) await A.wearLook(id,item.id,expected,check,rev);
          else await A.changeLook(id,rev,action,params,check);
          if (check()) {
            if (view) {close();apply();}
            else discard();
            toast(t(view?'applied':remove?'removed':item?'editDone':'saved'));
          }
        } catch (err) { failClosed(err); }
        finally {
          busy=false;
          for (const field of form.querySelectorAll('input,select'))field.disabled=false;
          sync();
        }
      };
      panel.showModal();
      if (rename)form.elements.title.select();
      sync();
      if(review)references(id,item).then(info=>{
        if(!check())return;
        reference=info.revision;
        usage.textContent=info.text;
        checked=true;
        sync();
      },err=>{
        if(check()){usage.textContent='';failClosed(err);}
      });
      if (upload) {
        const field=form.elements.image;
        const pending=picker={id,rev,version,choosing:false,hidden:false,changed:false,resume(){
          if (replace && pending.changed)display(null,field.files[0]);
          pending.changed=false;
        }};
        field.addEventListener('click',()=>{pending.choosing=true;});
        field.addEventListener('cancel',()=>{pending.choosing=false;});
        field.onchange=()=>{
          if (pending!==picker)return;
          pending.choosing=false;
          pending.changed=true;
          if (!pending.hidden)pending.resume();
        };
      }
      if(!needsPreview)return;
      pause(true);
      // Replacing a file or a model invalidates pending decodes. Only a
      // fully rendered preview may enable an appearance change.
      async function display(target,file) {
        const seq=++attempt,active=()=>!invalid && check() && seq===attempt;
        ready=false;model=null;portrait=null;sync();
        if (url)URL.revokeObjectURL(url);
        url=null;
        try {preview?.destroy();} catch {}
        preview=null;
        surface.hidden=!!(link&&!target || upload&&!file);
        surface.textContent='';
        if (surface.hidden)return;
        error.textContent='';
        surface.textContent=t('loading');
        try {
          await verify(id,version);
          if(!active())return;
          let entry,bytes;
          if (upload) {
            bytes=await photo(file);
            entry={portrait:new Blob([bytes],{type:'image/png'})};
          } else if (replace) {
            entry=await A.proposedLook(id,item.kind,expected);
          } else {
            entry=await A.look(id,item.id,{rev,previous:restore||prior,relink:target});
          }
          if(!active())return;
          if (entry.portrait) {
            const img=new Image(); img.alt=item.name;
            img.src=url=URL.createObjectURL(entry.portrait);
            await img.decode();
            if(!active())return;
            surface.replaceChildren(img);
            portrait=bytes;ready=true;sync();
          } else {
            const fr=document.createElement('iframe');
            fr.title=item.name;
            fr.onload=async()=>{
              if (!active())return;
              try {
                preview=fr.contentWindow.YWAvatarStage;
                const ok=await preview.open(entry.cfg.model,entry.cfg,{charId:id});
                if(!active())return;
                if(!ok)throw Error('preview');
                model=target;ready=true;sync();
              } catch {if (active())error.textContent=t('lookPreview');}
            };
            fr.src='avatar-stage.html?mode=preview';surface.replaceChildren(fr);
          }
        } catch(err) {
          if(!active())return;
          surface.hidden=true;
          failClosed(err);
          if ((view||restore) && item.kind!=='portrait' && err.code==='lookMissing') {
            error.insertAdjacentHTML('afterend',btn('relink',t(restore?'relinkOld':'relink'),'av-btn'));
            form.querySelector('[data-look=relink]').onclick=()=>{
              if (active())show('relink',id,rev,item,restore);
            };
          }
        }
      }
      if (link) {
        modelSelect.add(new Option(t('pickModel'),''));
        A.list(item.kind).then(models=>{
          if(!check())return;
          if (!models.length){error.textContent=t('importFirst');return;}
          models.forEach((m,i)=>modelSelect.add(new Option((i+1)+' · '+m.name,m.id)));
          modelSelect.disabled=false;
          modelSelect.onchange=()=>display(models.find(m=>m.id===modelSelect.value));
        },failClosed);
      } else if (!upload) display();
    }
    panel.oncancel=e=>{e.preventDefault(); close();};
    if (!W?.onVisibility)document.addEventListener('visibilitychange',()=>visibility(!document.hidden));
    root.addEventListener('pagehide',close);
    return {render,close,visibility};
  }
  root.YWWardrobe={init};
})(window);
