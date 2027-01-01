// One scroller may contain several sections, a profile and ordinary buttons.
// Keep native touch scrolling, stable button identities and bounded DOM for
// long directories. No user data or position is stored outside this page.
(function () {
  'use strict';
  const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
  const limit=32, pad=4;
  window.WarmthLinkDirectory=function (box) {
    const parts=new Map();
    let frame=0,closed=false;
    const observer=typeof ResizeObserver==='function' ? new ResizeObserver(measure) : null;
    function queue() {
      if (frame || closed) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if (closed || !box.isConnected || !box.clientHeight) return;
        draw();
      });
    }
    function measure(entries) {
      if(closed || !box.isConnected || !box.clientHeight)return;
      const changes=[];
      for (const part of parts.values()) {
        if(!part.probe || !entries.some(e=>e.target===part.probe))continue;
        const height=part.probe.offsetHeight;
        if(height && height!==part.size)changes.push([part,height]);
      }
      if(changes.length){
        const anchor=remember();
        for(const [part,size] of changes){
          part.size=size;
          prepare(part,part.data);
        }
        restore(anchor);
        queue();
      }else if(entries.some(e=>e.target===box))queue();
    }
    function position(node) {
      let y=0;
      while(node && node!==box) {
        y+=node.offsetTop;
        node=node.offsetParent;
      }
      return y;
    }
    function prepare(part,data) {
      if(data!==part.data) {
        part.index=new Map();
        data.forEach((row,i)=>part.index.set(row.id,i));
        part.dirty=true;
      }
      part.data=data;
      const large=data.length>limit;
      if (large!==part.large) {
        part.large=large;
        part.root.classList.toggle('windowed',large);
      }
      const height=large ? part.size*data.length+'px' : '';
      if (part.root.style.height!==height) {
        part.root.style.height=height;
        part.dirty=true;
      }
    }
    function rows(key,data,build,stamp) {
      const root=document.createElement('div');
      root.className='lk-rows';
      root.dataset.rows=key;
      if(key!=='pick')root.setAttribute('role','list');
      const part={key,root,build,stamp,live:new Map(),size:key==='rooms'?72:key==='pick'?56:60};
      parts.set(key,part);
      prepare(part,data);
      return root;
    }
    function paint(part,from,to,focus) {
      const {data,root,live,large,build,stamp,key,size}=part;
      // Do not detach the focused button when the user scrolls using a
      // pointer or the server moves a different conversation above it.
      const active=focus && live.get(focus.dataset?.id);
      const keep=active && active.button===focus ? (part.index.get(focus.dataset.id)??-1) : -1;
      if(!part.dirty && part.from===from && part.to===to && part.keep===keep)return;
      Object.assign(part,{from,to,keep,dirty:false});
      const indices=[];
      if(keep>=0 && keep<from) indices.push(keep);
      for(let i=from;i<to;i++) indices.push(i);
      if(keep>=to) indices.push(keep);
      const next=new Map();
      for(const i of indices){
        const item=data[i], previous=live.get(item.id);
        let entry=previous;
        if(!previous || previous.item!==item) {
          const values=stamp(item);
          if(!previous || !same(values,previous.values)) {
            const button=build(item);
            const slot=previous?.slot || document.createElement('div');
            slot.className='lk-slot';
            if(key!=='pick')slot.setAttribute('role','listitem');
            slot.replaceChildren(button);
            entry={slot,button,values};
          }
          entry.item=item;
        }
        const {slot,button}=entry;
        if(entry.i!==i || entry.total!==data.length || entry.large!==large || entry.size!==size) {
          if(key!=='pick' || button.getAttribute('role')==='radio') {
            const info=key==='pick'?button:slot;
            info.setAttribute('aria-posinset',String(i+1));
            info.setAttribute('aria-setsize',String(data.length));
          } else button.setAttribute('aria-description',(i+1)+' / '+data.length);
          slot.style.top=large?i*size+'px':'';
          slot.classList.toggle('first',i===0);
          Object.assign(entry,{i,total:data.length,large,size});
        }
        next.set(item.id,entry);
      }
      for (const [id,row] of live) if (!next.has(id)) row.slot.remove();
      let cursor=root.firstElementChild;
      for(const {slot} of next.values()){
        if(slot===cursor)cursor=cursor.nextElementSibling;
        else root.insertBefore(slot,cursor);
      }
      part.live=next;
      const resume=keep>=0 && next.get(data[keep].id)?.button;
      if(resume && document.activeElement!==resume)resume.focus({preventScroll:true});
    }
    function draw() {
      const top=box.scrollTop,bottom=top+box.clientHeight,focus=document.activeElement;
      const ranges=[];
      for(const part of parts.values()) {
        let from=0,to=part.data.length;
        if(part.large) {
          const y=position(part.root);
          from=Math.min(to,Math.max(0,Math.floor((top-y)/part.size)-pad));
          to=Math.max(0,Math.min(to,Math.ceil((bottom-y)/part.size)+pad));
        }
        ranges.push([part,from,to,focus]);
      }
      for(const args of ranges) paint(...args);
      // Use the actual row height for large text and theme overrides.
      // Measure on mount/resize, never on every pointer movement.
      for(const part of parts.values()){
        if(part.large && part.probe?.isConnected)continue;
        const probe=part.large ? part.live.values().next().value?.button : null;
        if(probe!==part.probe){
          if(part.probe)observer?.unobserve(part.probe);
          part.probe=probe;
          if(probe)observer?.observe(probe);
        }
      }
    }
    function remember() {
      const y=Math.max(0,box.scrollTop);
      if(y<=1)return {y:0};
      for(const {root,key,size,large,data,live} of parts.values()){
        const inside=y-position(root);
        if(!data.length || inside<0 || inside>=root.offsetHeight)continue;
        const marks=[];
        if(large){
          // Anchor a fully readable row. A clipped line above it can grow
          // when the user increases their text size.
          const first=Math.min(data.length-1,Math.ceil(inside/size));
          for(let i=first;i<Math.min(first+3,data.length);i++)
            marks.push({id:data[i].id,i,offset:inside-i*size});
        }else{
          for(const [id,{slot,i}] of live) {
            const offset=y-position(slot);
            if(offset<slot.offsetHeight) marks.push({id,i,offset});
            if(marks.length===3)break;
          }
        }
        return {key,y,marks};
      }
      return {y};
    }
    function restore(anchor) {
      if(!anchor)return;
      const part=parts.get(anchor.key);
      let target=anchor.y,move=Infinity;
      if(part) {
        const base=position(part.root);
        for(const mark of anchor.marks){
          const i=part.index.get(mark.id)??-1;
          if(i<0 || Math.abs(i-mark.i)>=move) continue;
          move=Math.abs(i-mark.i);
          target=(part.large?base+i*part.size:position(part.live.get(mark.id)?.slot))+mark.offset;
          if(!move)break;
        }
      }
      if(Math.abs(box.scrollTop-target)>.5)box.scrollTop=target;
    }
    function refresh(groups,anchor=remember()){
      for(const part of parts.values()) {
        if(groups?.[part.key])prepare(part,groups[part.key]);
        if(!part.large)paint(part,0,part.data.length,document.activeElement);
      }
      restore(anchor);
      draw();
    }
    function keydown(e) {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
      const row=e.target.closest?.('.lk-row[data-id]');
      if(!row)return;
      const part=parts.get(row.closest('.lk-rows')?.dataset.rows);
      const entry=part?.live.get(row.dataset.id);
      if(entry?.button!==row)return;
      const {data,root,size,large}=part;
      const count=Math.max(1,Math.floor(box.clientHeight/size)-1);
      const delta={ArrowDown:1,ArrowUp:-1,PageDown:count,PageUp:-count,Home:-data.length,End:data.length}[e.key];
      if(!Number.isFinite(delta))return;
      e.preventDefault();
      const i=Math.max(0,Math.min(entry.i+delta,data.length-1));
      const slot=part.live.get(data[i].id)?.slot;
      const y=large?position(root)+i*size:position(slot),h=large?size:slot.offsetHeight;
      if(y<box.scrollTop)box.scrollTop=y;
      else if(y+h>box.scrollTop+box.clientHeight)box.scrollTop=y+h-box.clientHeight;
      draw();
      part.live.get(data[i].id)?.button.focus({preventScroll:true});
    }
    function destroy() {
      closed=true;
      if(frame)cancelAnimationFrame(frame);
      box.removeEventListener('scroll',queue);
      box.removeEventListener('keydown',keydown);
      observer?.disconnect();
      parts.clear();
    }
    box.classList.add('lk-directory');
    box.addEventListener('scroll',queue,{passive:true});
    box.addEventListener('keydown',keydown);
    observer?.observe(box);
    return {rows,refresh,remember,destroy};
  };
})();
