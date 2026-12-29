// Private posts are loaded only when the signed-in user opens the feed.
// No offline copy, AI prompt, persistent draft or cross-account cache.
import { el, div, span, small, icon, input, button, action, primary, form } from './ui.mjs';

export function createFeed({
  main,
  header,
  valid,
  find,
  me,
  friends,
  profile,
  avatar,
  choose,
  sheet,
  close,
  ask,
  go,
  report,
}) {
  const L = window.WarmthLink;
  let page = 0,
    posts = [],
    busy = false,
    refreshTimer;
  const latest = div('live-posts'),
    composer = div('composer');
  const refresh = action('refresh-cw', '重新整理動態', () => load());
  const text = input('今天想分享什麼？', '', 300);
  let ids = [],
    more = false;
  // In-memory editors belong to one post and one recipient. A refresh must
  // never redirect pending text to a new peer, persist it, or submit it.
  const replies = new Map();
  const call = (p_action = 'view', args = {}) => L.rpc('social_feed', { p_action, ...args });
  const alive = () => valid() && latest.isConnected;
  const author = (id) => find(id) || { id, nickname: '好友' };
  function pause() {
    ++page;
    clearTimeout(refreshTimer);
    posts = [];
    replies.clear();
    latest.replaceChildren();
  }
  function reset() {
    pause();
    text.value = '';
    ids = [];
    busy = false;
  }
  function update() {
    if (!alive()) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (alive() && !L.hidden() && !busy) load(null, true);
    }, 250);
  }
  function visibility() {
    const count = ids.length;
    const picker = button(
      'quiet',
      '選擇分享對象',
      () =>
        choose(
          '選擇分享對象',
          friends(),
          ids,
          (selection) => {
            ids = selection;
            close();
            visibility();
          },
          [small('未選擇好友時，動態只有自己看得到。取消分享同時移除與對方的留言。')],
        ),
      icon(count ? 'users' : 'lock-keyhole', 16),
      count ? '指定 ' + count + ' 位好友' : '僅自己',
      icon('chevron-down', 15),
    );
    const submit = form(text, '發布', async () => {
      const body = text.value.trim();
      if (!body || busy) return;
      busy = true;
      try {
        await call('publish', { p_body: body, p_viewers: ids });
        if (!alive()) return;
        if (text.value.trim() === body) {
          text.value = '';
          ids = [];
          visibility();
        }
        await load();
      } finally {
        busy = false;
      }
    });
    composer.replaceChildren(div('panel editor', submit, picker));
  }
  function show() {
    main.replaceChildren(
      header(
        '動態',
        action('aperture', '朋友圈', () => go('Moments.dc.html')),
        refresh,
      ),
      composer,
      latest,
    );
    visibility();
    load();
  }
  async function load(before = null, background = false) {
    if (!alive()) return;
    const ticket = ++page;
    if (!posts.length) latest.replaceChildren(el('p', 'empty', '正在載入動態…'));
    try {
      let result = await call('view', { p_before: before });
      if (!alive() || ticket !== page) return;
      if (!composer.childElementCount) visibility();
      const next = before ? [...posts, ...result.posts] : result.posts;
      // Revalidate the pages already on screen after a revocation. Avoid
      // discarding older items or a half-written reply on a routine refresh.
      while (background && result.more && next.length && next.length < posts.length) {
        const prior = next.at(-1).id;
        result = await call('view', { p_before: prior });
        if (!alive() || ticket !== page) return;
        if (!result.posts.length || result.posts.at(-1).id === prior) break;
        next.push(...result.posts);
      }
      if (background && more === result.more && JSON.stringify(next) === JSON.stringify(posts)) return;
      posts = next;
      more = result.more;
      for (const [id, entry] of replies) {
        const post = posts.find((p) => p.id === id);
        if (!post || (post.user !== entry.peer && !post.comments.some((c) => c.user === entry.peer)))
          replies.delete(id);
      }
      const focus = document.activeElement;
      const editing = latest.contains(focus) && focus.tagName === 'INPUT';
      const selection = editing && [focus.selectionStart, focus.selectionEnd];
      latest.replaceChildren(
        div(
          'panel updates',
          posts.length ? posts.map(card) : el('p', 'empty', '沒有動態。可以先寫一則只給自己看的紀錄。'),
          result.more && button('quiet', '載入較早的動態', () => load(posts.at(-1).id)),
        ),
      );
      if (editing && focus.isConnected) {
        focus.focus({ preventScroll: true });
        focus.setSelectionRange(...selection);
      }
    } catch (e) {
      if (ticket !== page || !alive()) return;
      posts = [];
      replies.clear();
      latest.replaceChildren(
        div(
          'panel',
          el(
            'p',
            'hint',
            e.code === 'MISSING' ? '伺服器尚未安裝好友動態。可以先開啟餘溫朋友圈。' : e.message,
          ),
          button('quiet', '開啟朋友圈', () => go('Moments.dc.html')),
        ),
      );
      if (e.code === 'MISSING') composer.replaceChildren();
    }
  }
  function card(p) {
    const own = p.user === me().id,
      f = author(p.user);
    const who = div(
      'line',
      avatar(f, 38),
      span('copy', el('b', '', f.remark || f.nickname), small(new Date(p.at).toLocaleString('zh-TW'))),
    );
    const like = own
      ? small(p.likes + ' 人喜歡')
      : button(
          'quiet' + (p.liked ? ' liked red' : ''),
          p.liked ? '收回喜歡' : '喜歡',
          async () => {
            await call('like', { p_post: p.id, p_liked: !p.liked });
            await load();
          },
          icon('heart', 18),
          p.liked ? '已喜歡' : '喜歡',
        );
    const thread = div('thread'),
      write = replies.get(p.id)?.write || div('write');
    function reply(peer) {
      const entry = input('留言給' + author(peer).nickname, '', 200);
      replies.set(p.id, { peer, write, entry });
      write.replaceChildren(
        small('只有你與對方可以看見這段留言。'),
        form(entry, '送出', async () => {
          const body = entry.value.trim();
          if (!body || replies.get(p.id)?.entry !== entry) return;
          await call('comment', { p_post: p.id, p_peer: peer, p_body: body });
          if (replies.get(p.id)?.entry === entry && entry.value.trim() === body) replies.delete(p.id);
          await load();
        }),
      );
      entry.focus();
    }
    for (const c of p.comments) {
      const self = c.user === me().id;
      thread.append(
        div(
          'reply',
          div(
            'grow',
            small(self ? '我 → ' + author(own ? c.peer : p.user).nickname : author(c.user).nickname),
            el('p', '', c.text),
          ),
          self
            ? action('trash-2', '刪除留言', () => confirm('uncomment', '刪除這則留言？', { p_comment: c.id }))
            : [
                button('quiet', '回覆', () => reply(c.user)),
                action('flag', '檢舉留言者', () => report(author(c.user))),
              ],
        ),
      );
    }
    function confirm(kind, message, args = {}) {
      ask('管理動態', message, '確認', async () => {
        await call(kind, { p_post: p.id, ...args });
        if (alive()) {
          close();
          await load();
        }
      });
    }
    function audience() {
      sheet('分享對象', [
        small('可向任何已選好友收回分享，包括暫時限制互動的好友。收回時會一併刪除彼此在這篇的留言和喜歡。'),
        p.viewers.map((id) =>
          div(
            'row',
            avatar(author(id), 36),
            span('grow', author(id).nickname),
            button('soft', '收回分享', () => confirm('withdraw', '確定向這位好友收回分享？', { p_peer: id })),
          ),
        ),
      ]);
    }
    return el(
      'article',
      'post',
      own || !find(p.user) ? who : button('line', f.nickname, () => profile(f), who),
      el('p', '', p.text),
      div(
        'postActions',
        like,
        own
          ? p.viewers.length
            ? button('quiet', '分享對象', audience, '分享給 ' + p.viewers.length + ' 人')
            : small('僅自己')
          : button('quiet', '留言', () => reply(p.user), icon('message-circle', 17), '留言'),
        span('grow'),
        !own && action('flag', '檢舉作者', () => report(f)),
        own
          ? action('trash-2', '刪除動態', () => confirm('delete', '永久刪除這篇動態和全部留言？'))
          : action('eye-off', '隱藏動態', () =>
              confirm('hide', '不再顯示這篇動態，並移除你與作者在這篇動態的互動？'),
            ),
      ),
      thread,
      write,
    );
  }
  return { show, reset, pause, update };
}
