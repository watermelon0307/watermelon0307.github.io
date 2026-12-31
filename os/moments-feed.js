/* 在同一個本機帳號把朋友圈的公開副本及其互動一起移出或放回廣場。 */
(function () {
  'use strict';

  // Only coalesce independent edits. A post, its visibility, pending
  // jobs and reactions form a single unit: a stale snapshot must never
  // resurrect a withdrawn post or re-arm another page's cancelled job.
  const linked=new Set(['posts','notes','unread','seq','removedMirrors',
    'sched','srvGone','lastBy','feedAt','foot','used','usedAt']);
  const separate=new Set(['saved','sseen','gseen','muted','cfg','prof']);
  const equal=(a,b)=>a===b || JSON.stringify(a)===JSON.stringify(b);
  // Only transplant edits to existing posts. Keep the latest order and
  // never adopt a post that changed identity, audience or contents on the
  // other page. A simultaneous insertion can reuse a local sequence id.
  function rebasePosts(base,local,latest) {
    if (base.length!==local.length) return null;
    const existing=new Map(latest.map(p=>[p.id,p]));
    if (existing.size!==latest.length) return null;
    const edits=new Map();
    for (const [i,post] of local.entries()) {
      const was=base[i];
      if (post.id!==was.id) return null;
      if (equal(was,post)) continue;
      if (edits.has(post.id) || !equal(existing.get(post.id),was)) return null;
      edits.set(post.id,post);
    }
    if (!edits.size) return null;
    return latest.map(p=>edits.get(p.id)||p);
  }
  function mergePending(base,local,latest) {
    const changes=Object.keys(local).filter(k=>!equal(local[k],base[k]));
    const blocked=changes.some(k=>linked.has(k)) &&
      [...linked].some(k=>!equal(latest[k],base[k]));
    const data={...latest};
    const rebase=blocked && changes.includes('posts') &&
      changes.every(k=>!linked.has(k) || k==='posts' || k==='foot') &&
      (!changes.includes('foot') || equal(base.foot,latest.foot)) &&
      equal(base.removedMirrors,latest.removedMirrors) &&
      rebasePosts(base.posts,local.posts,latest.posts);
    let dirty=false,conflict=false;
    for (const key of changes) {
      const a=base[key], b=local[key], c=latest[key];
      if (equal(b,c)) continue;
      if (linked.has(key) && blocked) {
        if (rebase) {
          data[key]=key==='posts'?rebase:b;
          dirty=true;
        } else conflict=true;
        continue;
      }
      if (equal(a,c)) { data[key]=b; dirty=true; continue; }
      if (!separate.has(key) || ![a,b,c].every(v=>v && typeof v==='object' && !Array.isArray(v))) {
        conflict=true;
        continue;
      }
      const entries=new Map(Object.entries(c));
      for (const k of new Set([...Object.keys(a),...Object.keys(b)])) {
        if (equal(a[k],b[k]) || equal(b[k],c[k])) continue;
        if (!equal(a[k],c[k])) { conflict=true; continue; }
        if (Object.hasOwn(b,k)) entries.set(k,b[k]); else entries.delete(k);
        dirty=true;
      }
      data[key]=Object.fromEntries(entries);
    }
    return {data:dirty?data:latest,dirty,conflict};
  }

  const keyFor = id => 'moments:unlisted:' + id;
  const publicPost = post => post && post.by === 'me' && post.t !== 'story' && !post.removing &&
    post.vis === 0 && (!post.visK || post.visK === 'all') && Array.isArray(post.hide) && !post.hide.length;

  // Timeline storage uses the same keys in the shell and in the editor.
  const slots=new Map([['沈硯','yan'],['江逾白','bai'],['顧聞舟','zhou'],['玄','xuan'],['喬安','qiao']]);
  function slotKey(ch) {
    return slots.get(ch.name) || ('c'+String(ch.id).replace(/[^\w]/g,'').slice(-12));
  }
  function install(ctx, createPublicPost, restoreRows, allowed) {
    const db = ctx.db;
    // Keep a lightweight decision for scheduled tasks. Reusing the feed
    // snapshot avoids parsing the entire photo timeline for every character.
    let disabledHere=false, retired=false, controller=new AbortController();
    function backgroundEnabled() {
      return !retired && !controller.signal.aborted && window.YWIdn?.isCurrent?.()!==false;
    }
    let preference=null, signature='', excluded=new Set();
    function updatePreference(cfg) {
      const mode=cfg?.mode===1?1:0, per=cfg?.per || {};
      const blocked=mode ? Object.keys(per).filter(k=>per[k]?.on===false) : [];
      const next=JSON.stringify([mode,per]);
      const changed=next!==signature;
      signature=next;
      if (changed) preference={mode,per:cfg?.per || null};
      // A quick off/on for a role must not revive an old generation.
      const restricted=blocked.some(k=>!excluded.has(k));
      excluded=new Set(blocked);
      setBackground(cfg?.bg!==false,changed,restricted);
    }
    function setBackground(value,changed=false,restricted=false) {
      const enabled=!!value && !retired && !disabledHere && window.YWIdn?.isCurrent?.()!==false;
      if (enabled===!controller.signal.aborted && !changed) return;
      if (!enabled || restricted) controller.abort();
      if (enabled && controller.signal.aborted) controller=new AbortController();
      window.dispatchEvent(new CustomEvent('yw:moments-background',{detail:{enabled}}));
    }
    function refreshBackground() {
      disabledHere=false;
      updatePreference(sourceData()?.cfg);
    }
    function pauseBackground() {
      // Never send a new request after the user turns this off, even if
      // local storage rejected the preference. Show the failure in the UI.
      disabledHere=true;
      setBackground(false);
    }
    function retire() { retired=true;setBackground(false); }
    document.addEventListener('yowen:logout',retire);
    window.addEventListener('pagehide',event=>{if (!event.persisted) retire();});
    window.addEventListener('pageshow',event=>{if (event.persisted) reconcile(true);});

    function withdraw(id, remove) {
      const post = db.get("SELECT * FROM posts WHERE id = ? AND author_type = 'user' AND author_id = 'user'", id);
      if (post) {
        if (!remove) {
          if (db.getSetting(keyFor(id), null)) throw new Error('同編號的朋友圈副本已經存在');
          db.setSetting(keyFor(id), {
            post,
            comments: db.all('SELECT * FROM comments WHERE post_id = ?', id),
            notes: db.all('SELECT * FROM angel_notes WHERE ref = ?', id)
          });
        }
        db.run('DELETE FROM comments WHERE post_id = ?', id);
        db.run('DELETE FROM angel_notes WHERE ref = ?', id);
        db.run('DELETE FROM posts WHERE id = ?', id);
        db.run("UPDATE jobs SET status = 'cancelled' WHERE status = 'pending' AND type IN ('char_comment','netizen_comment','npc_comment') AND json_extract(payload,'$.postId') = ?", id);
      }
      if (remove) db.run('DELETE FROM settings WHERE key = ?', keyFor(id));
      return !!post;
    }

    function restore(id) {
      const snapshot = db.getSetting(keyFor(id), null);
      if (!snapshot) return false;
      restoreRows(db, 'posts', [snapshot.post], false);
      restoreRows(db, 'comments', snapshot.comments, false);
      restoreRows(db, 'angel_notes', snapshot.notes, false);
      db.run('DELETE FROM settings WHERE key = ?', keyFor(id));
      return true;
    }

    function commit(previous, post, saveLocal) {
      const id = previous?.srv || post?.srv;
      if (!id && !(publicPost(post) && post.text?.trim())) { saveLocal(); return; }
      let changed = false, undoLocal;
      try {
        db.tx(() => {
          if (id && !publicPost(post)) changed = withdraw(id, !post);
          else if (id) changed = restore(id);
          else {
            post.srv = createPublicPost(ctx, post.text.trim(), null, [], { deferEvent: true });
            changed = true;
          }
          undoLocal = saveLocal();
        });
      } catch (error) {
        if (undoLocal) undoLocal();
        throw error;
      }
      if (changed) ctx.bus.publish({ type: 'feed', scope: 'moments-audience', postId: id || post.srv, withdrawn: publicPost(post) ? [] : [id] });
    }

    function sourceData() {
      try {
        const raw=localStorage.getItem('warmth.moments');
        if (raw===null) return null;
        const value=JSON.parse(raw);
        if (Array.isArray(value?.posts) && (value.v==null || value.v===1)) return value;
      } catch {}
      return {cfg:{bg:false}};
    }
    function hiddenIds() {
      const data = sourceData();
      const ids = new Set(Array.isArray(data?.removedMirrors) ? data.removedMirrors : []);
      for (const post of Array.isArray(data?.posts) ? data.posts : []) {
        if (post?.by === 'me' && post.srv && !publicPost(post)) ids.add(post.srv);
      }
      return ids;
    }

    // 依朋友圈保存的來源編號核對舊副本。相同的可見範圍不會反覆寫入資料庫。
    let lastScope;
    function reconcile(onlyChanged = false) {
      const data = sourceData();
      updatePreference(data?.cfg);
      if (!Array.isArray(data?.posts)) return;
      const removals = Array.isArray(data.removedMirrors) ? data.removedMirrors : [];
      const linked = data.posts.filter(post => post?.by === 'me' && post.srv);
      const signature = JSON.stringify([removals, linked.map(post => [post.srv, publicPost(post)])]);
      if (onlyChanged && signature === lastScope) return;
      const actions = [], withdrawn = [];
      for (const id of removals) {
        if (db.get("SELECT id FROM posts WHERE id = ? AND author_type = 'user' AND author_id = 'user'", id) ||
            db.get('SELECT key FROM settings WHERE key = ?', keyFor(id))) {
          actions.push(() => withdraw(id, true));
          withdrawn.push(id);
        }
      }
      for (const post of linked) {
        if (publicPost(post)) {
          if (db.get('SELECT key FROM settings WHERE key = ?', keyFor(post.srv))) actions.push(() => restore(post.srv));
        } else if (db.get("SELECT id FROM posts WHERE id = ? AND author_type = 'user' AND author_id = 'user'", post.srv)) {
          actions.push(() => withdraw(post.srv, false));
          withdrawn.push(post.srv);
        }
      }
      if (actions.length) {
        db.tx(() => { for (const act of actions) act(); });
        ctx.bus.publish({ type: 'feed', scope: 'moments-audience', postId: '', withdrawn });
      }
      lastScope = signature;
    }
    reconcile();
    window.addEventListener('storage', event => {
      if (event.key == null || event.key === 'warmth.moments' || event.key.endsWith(':warmth.moments')) reconcile(true);
    });
    return {commit,reconcile,hiddenIds,backgroundEnabled,refreshBackground,pauseBackground,
      backgroundPreference:()=>preference,
      includesCharacter:ch=>!excluded.has(slotKey(ch)),
      canPostAs:id=>backgroundEnabled() && !!id && (!allowed || allowed(id)),
      backgroundSignal:()=>controller.signal};
  }
  window.WarmthMomentsFeed = { install,slotKey,publicPost,mergePending,equal };
})();
