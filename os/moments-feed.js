/* 在同一個本機帳號把朋友圈的公開副本及其互動一起移出或放回廣場。 */
(function () {
  'use strict';

  const keyFor = id => 'moments:unlisted:' + id;
  const publicPost = post => post && post.by === 'me' && post.t !== 'story' && !post.removing &&
    post.vis === 0 && (!post.visK || post.visK === 'all') && Array.isArray(post.hide) && !post.hide.length;

  function install(ctx, createPublicPost, restoreRows) {
    const db = ctx.db;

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
      try { return JSON.parse(localStorage.getItem('warmth.moments')); }
      catch { return null; }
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
    return { commit, reconcile, hiddenIds };
  }
  window.WarmthMomentsFeed = { install };
})();
