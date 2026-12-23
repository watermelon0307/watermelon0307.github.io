// 限時動態：全螢幕、點左右換、長按暫停、往下拉關閉。openStories(stage, { by }) 從這個人的開始，看完接下一位。
// 看過的人只有本人看得到（伺服器只給本人）。openViews(stage, 動態)：誰看過。
import { h, icon, iconBtn, avatar, name, nameOf, row, list, waiting, empty, broken, time, paint, area, css } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { hush, inkOn } from './body.mjs';
import { momentMenu } from './menu.mjs';
css(import.meta.url, './story.css');

export function openViews(stage, m) {
  let L = null, err = null; const s = stage.sheet({ title: '看過的人', body: () => (err ? broken(err, load) : !L ? waiting() : !L.length ? empty({ icon: 'eye', title: '還沒有人看過' }) : h('div.so-list.flat', L.map((x) => row({ key: x.by, person: D.who(x.by), title: name(nameOf(D.who(x.by))), sub: time.ago(x.at), end: x.liked ? icon('heart', 'fill') : null })))) });
  const load = () => D.views(m.id).then((l) => { L = l; s.title(l.length ? '看過的人 ' + l.length : '看過的人'); s.redraw(); }, (e) => { err = e; s.redraw(); }); load(); return s.done;
}
export function openStories(stage, { by } = {}) {
  const groups = new Map(); for (const x of [...D.S.stories].sort((a, b) => a.id - b.id)) { if (!groups.has(x.by)) groups.set(x.by, []); groups.get(x.by).push(x.id); }
  const order = [...groups.keys()].filter((k) => k === by || k !== D.meId()).sort((a, b) => fresh(b) - fresh(a)); function fresh(k) { return groups.get(k).some((id) => !D.row(id)?.seen) ? 1 : 0; }
  if (by && order.includes(by)) { order.splice(order.indexOf(by), 1); order.unshift(by); } if (by === D.meId()) order.length = 1; if (!order.length) { stage.toast('限時動態已過期'); return null; }
  return stage.push((v) => {
    let g = 0, i = 0, raf = 0, t0 = 0, left = 5000, hold = 0, film = null, m = null, text = '', token = 0, bar = null; v.el.classList.add('ms'); v.el.setAttribute('aria-label', '限時動態'); v.head.remove();
    const root = h('div.ms-root'); v.body.replaceChildren(root); const ids = () => groups.get(order[g]).filter((id) => D.row(id));
    i = Math.max(0, ids().findIndex((id) => !D.row(id).seen));
    const pause = (n) => { hold += n; if (hold > 0) { film?.pause(); } else { hold = 0; t0 = performance.now(); film?.play().catch(() => {}); } };
    const tick = (now) => { raf = requestAnimationFrame(tick); if (!m || !bar) return; if (stage.layers.length || document.hidden) { t0 = now; film && !film.paused && film.pause(); return; } if (hold) { t0 = now; return; } if (film) { if (film.paused && film.readyState > 2) film.play().catch(() => {}); if (film.duration) { bar.style.transform = `scaleX(${Math.min(1, film.currentTime / film.duration)})`; } return; } if (t0 === 0) return; left -= now - t0; t0 = now; bar.style.transform = `scaleX(${Math.min(1, 1 - left / 5000)})`; if (left <= 0) step(1); };
    const step = (n) => { const L = ids(); if (i + n >= 0 && i + n < L.length) { i += n; show(); } else if (n > 0 && g + 1 < order.length) { g++; i = Math.max(0, ids().findIndex((id) => !D.row(id).seen)); show(); } else if (n < 0 && g > 0) { g--; i = 0; show(); } else if (n > 0) v.close(); else show(); };
    function show() {
      const L = ids(); if (!L.length) { if (g + 1 < order.length) { g++; i = 0; return show(); } return v.close(); } i = Math.min(i, L.length - 1); m = D.row(L[i]); const my = ++token, p = D.who(m.by), own = D.mine(m), f = m.media[0]; film?.pause(); film = null; left = 5000; t0 = 0; text = ''; hold = 0;
      const start = () => { if (my === token) { t0 = performance.now(); D.seen([m.id]); } }, isV = m.type === 'video';
      const pic = f && !f.gone && (isV ? h('video', { playsinline: true, muted: false, poster: '', onended: () => my === token && step(1) }) : h('img', { alt: m.text || '限時動態' }));
      if (pic) mediaURL(f.id).then((u) => { if (my !== token) return; pic.src = u; if (isV) { film = pic; hush(null); pic.play().catch(() => { pic.muted = true; return pic.play().catch(() => {}); }); start(); } else pic.decode?.().then(start, start); }, () => { if (my === token) { stage.toast('這張沒有載入'); start(); } }); else start();
      const a = m.data?.a || '#C9D8E4', b = m.data?.b || '#5F7F9C';
      paint(root, h('div.ms-stage', { key: 's' + m.id, class: pic ? 'pic' : 'word', style: { '--a': a, '--b': b, '--ia': inkOn(a) }, onpointerdown: down }, pic, m.text && h('p', { 'data-no-hans': '' }, m.text)),
        h('div.ms-top', { key: 't' + m.id }, h('div.ms-bars', L.map((id, n) => h('i', { class: n < i && 'done' }, h('u', { ref: n === i ? (el) => { bar = el; } : undefined })))),
          h('div.ms-by', h('button', { 'aria-label': '看名片', onclick: () => go(stage, 'person', { id: m.by }) }, avatar(p, 36, { plain: true }), h('b', name(nameOf(p))), h('small', time.ago(m.at))), iconBtn('more', '更多', () => momentMenu(stage, m, { gone: () => {} }).then(() => v.alive && (D.row(m.id) ? null : show()), (e) => stage.fail(e))), iconBtn('x', '關閉', () => v.close()))),
        h('div.ms-foot', { key: 'f' + m.id }, own ? h('button.ms-seen', { onclick: () => openViews(stage, m) }, icon('eye'), m.views ? m.views + ' 人看過' : '還沒有人看過') : m.pal === false ? null : [h('div.ms-in', h('input', { placeholder: '留言', 'aria-label': '留言', maxlength: 500, enterkeyhint: 'send', onfocus: () => pause(1), onblur: () => pause(-1), oninput: (e) => { text = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && text.trim()) { const t = text, id = m.id; e.currentTarget.value = ''; text = ''; e.currentTarget.blur(); D.say(id, t.trim()).then(() => stage.toast('已送出'), (x) => stage.fail(x)); } } })), heart()]));
      const next = D.row(L[i + 1]); if (next?.media[0] && next.type === 'image') mediaURL(next.media[0].id).then((u) => { new Image().src = u; }, () => {});
    }
    const heart = () => h('button.so-ib.ms-heart', { key: 'like', class: m.liked && 'on', 'aria-label': m.liked ? '取消讚' : '讚', onclick: (e) => { const b = e.currentTarget, id = m.id, yes = !D.row(id).liked; b.classList.toggle('on', yes); D.like(id, yes).then(() => { if (m.id === id) m = D.row(id) || m; }, (x) => { b.classList.toggle('on', !yes); stage.fail(x); }); } }, icon('heart', m.liked ? 'fill' : undefined));
    function down(e) {
      if (e.button) return; const x0 = e.clientX, y0 = e.clientY, at = performance.now(), el = e.currentTarget, R = v.el.getBoundingClientRect(); let dy = 0; pause(1); const quiet = setTimeout(() => root.classList.add('quiet'), 260);
      try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
      const mv = (ev) => { dy = ev.clientY - y0; if (dy > 6) root.style.transform = `translateY(${dy * .6}px) scale(${1 - Math.min(.12, dy / 2400)})`; };
      const up = (ev) => { clearTimeout(quiet); for (const [t, fn] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) el.removeEventListener(t, fn); root.classList.remove('quiet'); root.style.transform = ''; pause(-1); if (ev.type === 'pointercancel') return; if (dy > 110) return v.close(); if (performance.now() - at < 260 && Math.hypot(ev.clientX - x0, dy) < 12) step(ev.clientX - R.left < R.width * .32 ? -1 : 1); };
      for (const [t, fn] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) el.addEventListener(t, fn);
    }
    v.el.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); if (e.key === ' ') { e.preventDefault(); pause(hold ? -1 : 1); } });
    show(); raf = requestAnimationFrame(tick); v.on(() => { cancelAnimationFrame(raf); token++; film?.pause(); });
  });
}
