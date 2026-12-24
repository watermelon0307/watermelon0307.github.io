// 時間膠囊：寫給以後的信。封起來之後，到那天之前連寫的人也拿不到內容（伺服器擋，見 20270407 的 until 與 20270420）。
//
// capsule：title 信封上的字（一直看得到）· body 信 · opens 哪一天打開 · data.wax 封蠟 0–3 · data.pics 照片 · data.voice { id, secs, wave }
//          state 'open'＝到了日子，伺服器通知過了
// 標記 seen＝我打開了。封好就不能改，只能整封刪掉
import { h, svg, css, icon, btn, input, time, name } from '../social/kit.mjs';
import { rpc, cache, prefs } from '../social/net.mjs';
import { blobURL, record, voice, vault } from '../social/media.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { Shots, shotRow, photo, look, who, away, dots, still } from './memory-kit.mjs';
await css(import.meta.url, './capsule.css');

const WAX = ['磚紅', '深藍', '墨綠', '琥珀'], MOTION = 'capsule.motion';
const shut = (x) => x.sealed === 'until' || x.busy && x.fresh;
const wax = (x) => (WAX[x.data?.wax] ? x.data.wax : 0);
/** 信封的背面：摺線、封蠟、信封上的字 */
const envelope = (x, o = {}) => h((o.onclick ? 'button' : 'div') + '.ca-env', { key: o.key, class: ['w' + wax(x), o.class], onclick: o.onclick, 'aria-label': o.onclick ? '信封：' + (x.title || '時間膠囊') : undefined },
  svg('svg.ca-fold', { viewBox: '0 0 320 200', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M0 200L128 96M320 200L192 96' }), svg('path.flap', { d: 'M0 0L160 118L320 0' })),
  h('span.ca-wax', { 'aria-hidden': 'true' }, icon('feather', 17)), h('span.ca-face', h('b', { 'data-no-hans': '' }, x.title || '給以後的我們'), x.opens > 0 && h('i.mk-num', dots(x.opens))));

export default { open(app, item) { const x = app.store.get(item?.id || item), one = x?.kind === 'capsule' ? x : null; home(app, one?.id); if (one && !shut(one)) setTimeout(() => openIt(app, one.id), 60); } };

/** 還有幾天；兩年以上寫幾年 */
const far = (g) => (g >= 730 ? [h('b.mk-num', String(Math.floor((g + 4) / 365.25))), ' 年'] : [h('b.mk-num', String(g)), ' 天']);

/** want：從聊天的卡片點進來的那一封。還沒到日子就把它放在最上面，不會點了這封卻看到別封 */
function home(app, want) {
  const s = app.store;
  app.page((v) => {
    const failed = oops(app, () => v.redraw());
    v.right(app.more(() => [{ icon: 'mail-open', label: '開信動畫', sub: prefs.peek(MOTION) === 'off' ? '已關閉' : '已開啟', run: () => { prefs.set(MOTION, prefs.peek(MOTION) === 'off' ? null : 'off'); app.toast(prefs.peek(MOTION) === 'off' ? '開信動畫已關閉' : '開信動畫已開啟'); } }]));
    const info = (x) => { const mine = x.author === app.me && !locked(app), l = app.stage.sheet({ title: x.title || '給以後的我們', body: h('dl.ca-info', h('div', h('dt', '寫信的人'), h('dd', name(who(app, x.author)))), h('div', h('dt', '封好'), h('dd.mk-num', dots(x.made))), h('div', h('dt', '打開'), h('dd.mk-num', dots(x.opens)))),
      foot: locked(app) ? null : [mine && btn('刪除這封信', async () => { l.close(); if (!await app.stage.confirm({ title: '刪除這封信？', text: '沒有人看過裡面寫了什麼。30 天內可以復原。', ok: '刪除', danger: true })) return; try { await s.drop(x.id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(x.id).catch(failed) } }); } catch (e) { failed(e); } }, { kind: 'bad' }), btn('發到聊天', () => { l.close(); app.share(x).catch(failed); })].filter(Boolean) }); };
    v.draw(() => {
      v.title('時間膠囊', { sub: away(app) ? '離線' : app.room.title });
      const all = s.list('capsule'), wait = all.filter(shut).sort((a, b) => a.opens - b.opens), here = all.filter((x) => !shut(x) && !myMark(x, 'seen')).sort((a, b) => a.opens - b.opens), read = all.filter((x) => !shut(x) && myMark(x, 'seen')).sort((a, b) => b.opens - a.opens), off = locked(app);
      const top = wait.find((x) => x.id === want) || here[0] || wait[0], ready = !!top && !shut(top), rest = [...here, ...wait].filter((x) => x !== top), write = (kind) => btn(all.length ? '寫一封信' : '寫第一封', () => compose(app), { kind, icon: 'feather', key: 'w' });
      v.foot(ready ? [!off && write(), btn('打開', () => openIt(app, top.id), { kind: 'main', icon: 'mail-open', key: 'o' })] : !off && write('main'));
      if (!all.length) return [lockBar(app), h('div.ca-first', { key: 'first' }, envelope({ title: '給以後的我們', data: {} }), h('h2', '寫給以後的信'))];
      const g = top && Math.max(0, time.dayGap(top.opens, s.now()));
      return [lockBar(app), top && h('section.ca-hero', { key: 'hero' }, h('p.ca-left', ready ? h('b.t', '可以打開了') : g ? ['還有 ', far(g)] : h('b.t', '就是今天 ' + time.clock(top.opens))), envelope(top, { onclick: () => (ready ? openIt(app, top.id) : info(top)) }),
          h('p.ca-from', name(who(app, top.author)), ' 封於 ', h('i.mk-num', dots(top.made)))),
        rest.length > 0 && h('section.ca-box', { key: 'box', 'aria-label': '其他的信' }, rest.map((x) => h('button', { key: x.id, class: 'w' + wax(x), onclick: () => (shut(x) ? info(x) : openIt(app, x.id)) }, h('span.ca-dot', { 'aria-hidden': 'true' }), h('span.t', { 'data-no-hans': '' }, x.title || '給以後的我們'), h('small', shut(x) ? far(Math.max(1, time.dayGap(x.opens, s.now()))) : '可以打開')))),
        read.length > 0 && h('section.ca-read', { key: 'read' }, h('h3', '打開過的'), read.map((x) => h('button', { key: x.id, onclick: () => letter(app, x.id) }, h('i.mk-num', dots(x.opens)), h('span.t', { 'data-no-hans': '' }, x.title || '給以後的我們'), h('small', name(who(app, x.author))))))];
    });
  });
}

// ---------- 寫一封：先寫信，再裝進信封 ----------
async function compose(app) {
  const box = cache('capsule.draft.' + app.room.id), f = { body: '', title: '', wax: 0, day: '', ...box.get() }, shots = new Shots(null, 4); let rec = null, sent = false;
  const keep = () => box.set(f.body || f.title ? f : null), has = () => !!(f.body.trim() || shots.list.length || rec);
  app.push((v) => {
    v.title('寫一封信'); v.el.classList.add('ca-write'); v.on(() => { if (!sent && f.body.trim()) app.toast('草稿已保留'); });
    const grow = (el) => { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 34 * 10) + 'px'; }, foot = () => v.foot(btn('裝進信封', () => seal(v), { kind: 'main', disabled: !has() }));
    v.draw(() => { foot(); return [
      h('div.ca-paper', { key: 'paper' }, h('textarea', { key: 'body', value: f.body, maxlength: 12000, placeholder: '寫給那一天的我們', 'aria-label': '信的內容', ref: (el) => requestAnimationFrame(() => el.isConnected && grow(el)), oninput: (e) => { f.body = e.currentTarget.value; grow(e.currentTarget); keep(); foot(); } }), h('i.mk-num', dots(Date.now()))),
      h('div.ca-more', { key: 'more' }, shotRow(app, shots, () => v.redraw()), rec ? h('div.ca-rec', { key: 'rec' }, voice(rec.data, rec.secs, { wave: rec.wave, key: 'v' + rec.data.length }), h('button', { 'aria-label': '拿掉錄音', onclick: () => { rec = null; v.redraw(); } }, icon('x', 18))) : h('button.ca-mic', { key: 'mic', onclick: app.run(async () => { const r = await record(app.stage, { max: 60 }); if (r) { rec = r; v.redraw(); } }) }, icon('mic', 20), '錄一段話'))]; });
    setTimeout(() => v.alive && v.body.querySelector('textarea')?.focus({ preventScroll: true }), 340);
  });

  async function seal(letterView) {
    const plus = (y, m = 0) => { const d = new Date(); d.setHours(9, 0, 0, 0); const day = d.getDate(); d.setDate(1); d.setFullYear(d.getFullYear() + y, d.getMonth() + m); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return time.dayKey(d); };
    const quick = [['一個月後', plus(0, 1)], ['半年後', plus(0, 6)], ['一年後', plus(1)]], min = time.dayKey(Date.now() + 864e5), max = plus(20);
    if (!f.day || f.day < min) f.day = plus(1);
    app.push((v) => {
      v.title('裝進信封');
      rpc('mini_trail', { p_room: app.room.id, p_limit: 1 }).then((r) => { const y = r.start?.at && time.yearly(time.dayKey(r.start.at)); if (y?.years > 0 && y.days > 0) { quick.push([(app.room.direct ? '認識滿 ' : '群組滿 ') + y.years + ' 年', time.dayKey(y.next)]); v.redraw(); } }, () => {});
      const go = app.run(async () => {
        const opens = time.fromKey(f.day) + 9 * 36e5; if (!(f.day >= min)) { app.toast('最早只能選明天'); return; } if (f.day > max) { app.toast('最長 20 年'); return; }
        try {
          const pics = await shots.up(app.room.id); if (rec && !rec.id) { const { putBlob } = await import('../social/media.mjs'); rec.id = await putBlob(app.room.id, rec.data, '錄音'); }
          const p = app.store.add('capsule', { title: f.title.trim() || '給以後的我們', body: f.body.trim(), opens, data: { wax: f.wax, pics: pics.length ? pics : null, voice: rec ? { id: rec.id, secs: rec.secs, wave: rec.wave } : null } }); await p;
          for (const id of [...pics, rec?.id]) if (id) vault.del('blob', id);   // 這台裝置也不留
          sent = true; box.set(null); v.close(); letterView.close(); app.toast('封好了', { action: { label: '發到聊天', run: () => app.share(app.store.get(p.id) || { id: p.id }).catch(oops(app)) } });
        } catch (e) { oops(app, () => v.redraw())(e); }
      });
      v.foot(btn('封起來', go, { kind: 'main' }));
      v.draw(() => [h('div.ca-pack', { key: 'env' }, envelope({ title: f.title, data: { wax: f.wax }, opens: time.fromKey(f.day) || 0 })),
        h('div.ca-waxes', { key: 'wax', role: 'radiogroup', 'aria-label': '封蠟' }, WAX.map((t, i) => h('button', { key: i, class: 'w' + i, role: 'radio', 'aria-checked': f.wax === i, 'aria-label': t, onclick: () => { f.wax = i; keep(); v.redraw(); } }, h('i')))),
        h('label.ca-fld', { key: 'title' }, h('span', '信封上的字'), input({ value: f.title, max: 24, placeholder: '給以後的我們', label: '信封上的字', oninput: (t) => { f.title = t; keep(); v.redraw(); } })),
        h('div.ca-fld', { key: 'day' }, h('span', '打開的日子'), h('div.ca-days', quick.map(([t, k]) => h('button', { key: t, 'aria-pressed': f.day === k, onclick: () => { f.day = k; keep(); v.redraw(); } }, t))), input({ type: 'date', value: f.day, min, label: '打開的日子', onchange: (t) => { f.day = t; keep(); v.redraw(); } })),
        h('p.ca-note', { key: 'n' }, '封好後，到那天之前你也不能看或修改。')]);
    });
  }
}

// ---------- 打開 ----------
async function openIt(app, id) {
  const x = app.store.get(id); if (!x || shut(x)) return; const first = !myMark(x, 'seen');
  if (first && !locked(app)) app.store.mark(id, 'seen').catch(() => {});
  if (!first || still() || prefs.peek(MOTION) === 'off') { letter(app, id); return; }
  const el = h('div.ca-opening', { role: 'status', 'aria-label': '正在打開' }, h('div.ca-anim', { class: 'w' + wax(x) }, h('div.back'), h('div.sheet', h('span', { 'data-no-hans': '' }, x.body.slice(0, 60))), h('div.front', svg('svg', { viewBox: '0 0 320 200', preserveAspectRatio: 'none', 'data-so': '' }, svg('path', { d: 'M0 0L160 118L320 0V200H0Z' }), svg('path.ln', { d: 'M0 200L128 96M320 200L192 96' }))), h('div.flap', svg('svg', { viewBox: '0 0 320 118', preserveAspectRatio: 'none', 'data-so': '' }, svg('path', { d: 'M0 0L160 118L320 0Z' }))), h('span.ca-wax', icon('feather', 17))));
  let over = false; const end = () => { if (over) return; over = true; letter(app, id); el.classList.add('bye'); setTimeout(() => el.remove(), 260); };
  el.addEventListener('click', end); app.stage.root.insertBefore(el, app.stage.toastEl); setTimeout(end, 1500);
}
function letter(app, id) {
  const s = app.store;
  app.page((v) => {
    v.el.classList.add('ca-letter');
    const failed = oops(app, () => v.redraw());
    v.right(app.more(() => { const x = s.get(id); return !x ? [] : [!locked(app) && { icon: 'heart-handshake', label: '收進共同記憶', run: () => app.open('memory').then((a) => a?.keep?.({ p: x.author, day: time.dayKey(x.opens), text: x.body || x.title })) },
      x.author === app.me && !locked(app) && { icon: 'trash', label: '刪除這封信', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除這封信？', text: '所有人都看不到了。30 天內可以復原。', ok: '刪除', danger: true })) return; try { v.close(); await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(failed) } }); } catch (e) { failed(e); } } }]; }, { share: () => s.get(id) }));
    v.draw(() => {
      const x = s.get(id); if (!x || shut(x)) { v.title('信'); return h('p.so-wait', '這封信不在了'); } v.title(x.title || '給以後的我們');
      const seen = marks(x, 'seen').filter((m) => m.p !== app.me), rest = app.room.others.length - seen.length, V = x.data.voice, g = -time.dayGap(x.made, x.opens);
      return [h('article.ca-paper.read', { key: 'p' }, h('header.mk-num', dots(x.made)), x.body && h('p', { 'data-no-hans': '' }, x.body),
          V?.id && h('div.ca-voice', { key: 'voice' }, voice(() => blobURL(V.id), V.secs, { wave: Array.isArray(V.wave) ? V.wave.map(Number) : null, key: V.id })),
          (x.data.pics || []).length > 0 && h('div.ca-pics', { class: x.data.pics.length === 1 && 'one' }, x.data.pics.map((p, i) => photo(p, { onclick: () => look(app.stage, x.data.pics, i) }))),
          h('footer', name(who(app, x.author)))),
        h('p.ca-seen', { key: 'seen' }, g > 0 && ['等了 ', h('i.mk-num', String(g)), ' 天'], g > 0 && app.room.others.length > 0 && '・', app.room.others.length > 0 && (rest <= 0 ? (app.room.direct ? '兩個人都看過了' : '大家都看過了') : app.room.direct ? '對方還沒打開' : '尚有 ' + rest + ' 位還沒打開'))];
    });
  });
}
