// 正在播的那一頁。主播看到的是自己的觀景窗，其他人看到的是從主播裝置傳來的畫面；留言疊在下面，不進場也看得到。
// 離開這一頁：主播＝結束直播，上麥的人＝放下麥克風，觀眾＝空出位子。
import { h, icon, btn, iconBtn, avatar, paint, row, list, section, time } from '../../social/kit.mjs';
import { cache, minor } from '../../social/net.mjs';
import { putBlob } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { now } from '../sync/clock.mjs';
import { Air, MOST, canScreen, canWatch } from './air.mjs';
import { Rig, meter, mic, players, still, stop, wakeSound } from './gear.mjs';
import { bars, finder, snow, vu } from './look.mjs';
import { backstage, hostOf, nameOf, program, says, titleOf } from '../live.mjs';
import { sayLine } from './pages.mjs';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;   // 減少動態效果：音量表一秒只動兩三次
const ms = (t) => (t == null ? null : typeof t === 'number' ? t : Date.parse(t));
/** o.rig＝我是主播，器材已經準備好；o.only＝只走中繼。回傳這一頁；開不成就丟錯，不留空頁 */
export async function airPage(ctx, id, o = {}) {
  const { app } = ctx, s = app.store, pref = cache('live.pref'), only = o.only ?? !!pref.get()?.only, screens = players(); let page = null, tell = () => {}, lost = () => {};
  const air = new Air({ id, only, tell: () => tell(), lost: (e) => lost(e) }); let full = '';
  if (o.rig) { air.send({ audio: o.rig.audio, video: o.rig.video, screen: o.rig.mode === 'screen' }); await air.enter(); if (air.role !== 'host') { await air.leave().catch(() => {}); throw new Error('現在是別人在播，換你播要請他把直播交給你。'); } air.act('set', { mode: o.rig.mode, off: false, mic: o.rig.micOn && o.rig.hasMic }).catch(() => {}); }

  page = app.push((v) => {
    v.el.classList.add('live-dark', 'live-air');
    let rig = o.rig || null, voice = null, joining = !o.rig, blocked = false, gone = false, ending = false, side = false, lv = null, lvOf = null, raf = 0, slow = 0, tick = 0, sayNode = null, away = 0, key = '', crowd = null, moved = false;
    const item = () => { const a = s.get(id), b = air.item; return !a ? (b ? { ...b, marks: (b.marks || []).map((m) => ({ ...m, at: ms(m.at) })), data: b.data || {}, state: b.state || '' } : null) : b && b.ver > a.ver ? { ...a, ...b, data: b.data || {}, state: b.state || '', marks: (b.marks || []).map((m) => ({ ...m, at: ms(m.at) })) } : a; };
    const d = () => item()?.data || {}, host = () => (item() ? hostOf(item()) : null), role = () => (air.live ? air.role : ''), boss = () => role() === 'host', secs = () => Math.max(0, (now() - (d().began || now())) / 1000), name = (p) => nameOf(app, p), who = (p) => app.room.person(p), fail = (e) => app.stage.fail(e);
    const here = () => air.seats.filter((x) => !x.late), mode = () => (boss() ? rig?.mode : d().mode) || 'cam', act = (n, x) => air.act(n, x).catch(fail);

    // ---------- 骨架：影片不能重做 ----------
    const video = screens.v, glass = h('div.live-glass', { keep: true }, video), noise = snow(), needle = vu(), lamps = bars(), mid = h('div.live-mid'), frame = finder({ key: 'f' }), top = h('div.live-top'), cards = h('div.live-cards'), talk = h('div.live-says', { keep: true, tabindex: '-1' }), inner = h('div.in'), tools = h('div.live-tools'), say = h('div.live-say'); talk.append(inner);
    const root = h('div.live-stage', { keep: true }, h('div.live-pic', glass, noise, frame, mid, h('div.live-lv', lamps.el)), top, h('div.live-low', cards, talk, tools, say)); for (const a of screens.a) { a.hidden = true; root.append(a); }
    for (const e of ['touchstart', 'wheel']) talk.addEventListener(e, () => { away = Date.now(); }, { passive: true });
    const shape = () => { const w = video.videoWidth, k = video.videoHeight; root.classList.toggle('tall', w > 0 && k > w * 1.05); root.classList.toggle('flip', boss() && rig?.mode === 'cam' && rig.front); }; video.addEventListener('resize', shape); video.addEventListener('loadedmetadata', shape);
    const attach = (el, st, muted) => { if (el.srcObject === st) { if (st && el.paused && !blocked && st.getTracks().length) play(el); return; } if (el.src) { el.removeAttribute('src'); el.load(); } el.muted = !!muted; el.srcObject = st; if (st) play(el); };
    const play = (el) => { const p = el.play(); p?.catch((e) => { if (e.name === 'NotAllowedError' && !boss() && !blocked) { blocked = true; draw(); } }); };
    const wire = () => { if (boss()) attach(video, rig?.pic || null, true); else attach(video, air.host?.stream || null, false); const vs = air.voices; screens.a.forEach((a, i) => attach(a, vs[i]?.stream || null, false)); };

    // ---------- 進來、換角色 ----------
    const get = async () => { if (host() === app.me && !rig) { await backstage(ctx, id); v.close(); return; } joining = true; full = ''; draw(); try { await screens.wait; await air.enter(); } catch (e) { if (e.code === 'LINK_FULL' || e.code === 'LINK_WAIT') { full = e.code === 'LINK_FULL' ? '六個位子都有人了。先在這裡看留言，有人離開就能進來。' : '主播還沒準備好，開始的時候這裡會亮起來。'; } else if (e.code === 'LINK_TOO_LATE' || e.code === 'LINK_GONE') { check(); } else { full = ' '; fail(e); } } finally { joining = false; if (v.alive) draw(); } };
    const again = async () => { try { await air.enter(); } catch (e) { fail(e); } };
    /** 上麥：先拿麥克風，再換一條能說話的線 */
    const speak = app.run(async () => { wakeSound(); const m = await mic(); if (!v.alive) { stop(m); return; } voice = m; m.getAudioTracks()[0].onended = () => { if (voice === m) quiet(); }; air.send({ audio: m.getAudioTracks()[0], video: null }); await air.enter(); if (air.role !== 'voice') { stop(voice); voice = null; air.send({ audio: null }); } draw(); });
    const quiet = () => { stop(voice); voice = null; air.send({ audio: null }); return air.act('call', { p: app.me, on: false }).catch(() => {}).then(again); };
    /** 接手：先選要用什麼播，問完權限才換人 */
    const take = app.run(async () => {
      const how = await app.stage.choose({ title: '你要用什麼播', items: [{ id: 'cam', title: '鏡頭', icon: 'camera' }, canScreen() && { id: 'screen', title: '分享畫面', icon: 'monitor' }, { id: 'voice', title: '只有聲音', icon: 'mic' }].filter(Boolean) }); if (!how) return; wakeSound();
      const r = new Rig(cut); try { await r.set(how); await air.act('take'); } catch (e) { r.close(); throw e; } stop(voice); voice = null; rig = r; air.send({ audio: r.audio, video: r.video, screen: how === 'screen' }); try { await air.enter(); await air.act('set', { mode: how, off: false, mic: r.hasMic }); } catch (e) { full = ' '; draw(); throw e; } draw(); app.toast('換你播了');
    });
    /** 伺服器說的角色跟手上的東西對不起來：收掉 */
    const settle = () => {
      if (!air.live || !air.role || air.again) return; const x = item(); if (!x || x.state !== 'on') return;
      if (rig && hostOf(x) !== app.me) { rig.close(); rig = null; air.send({ audio: null, video: null, screen: false }); video.srcObject = null; again(); app.toast('直播交給' + app.room.nameOf(hostOf(x)) + '了'); }
      else if (voice && !(d().voice || []).includes(app.me)) { stop(voice); voice = null; air.send({ audio: null }); again(); app.toast('主播請你先下麥'); }
    };
    function cut(what) { if (!v.alive || !rig) return; air.send({ audio: rig.audio, video: rig.video, screen: false }); if (what !== 'mic') act('set', { mode: rig.mode }); else act('set', { mic: false }); app.toast(what === 'screen' ? '停止分享畫面了，現在只有聲音' : what === 'mic' ? '麥克風斷掉了' : '鏡頭斷掉了，現在只有聲音'); draw(); }
    if (o.rig) o.rig.cut = cut;

    // ---------- 主播的手 ----------
    const swap = (m, front) => app.run(async () => { wakeSound(); await rig.set(m, front).finally(() => air.send({ audio: rig.audio, video: rig.video, screen: rig.mode === 'screen' })); if (m !== d().mode || d().off) await air.act('set', { mode: m, off: false }); draw(); });
    const mute = app.run(async () => { rig.mute(rig.micOn); draw(); await air.act('set', { mic: rig.micOn }); }), hide = app.run(async () => { rig.hide(rig.camOn); draw(); await air.act('set', { off: !rig.camOn }); });
    const snap = app.run(async () => { const u = still(video); if (!u) { app.toast('現在沒有畫面可以留。'); return; } const bid = await putBlob(app.room.id, u, '直播 ' + time.track(secs()) + '.jpg'); await air.act('shot', { id: bid }); app.toast('留了一張，結束之後在節目單看得到'); });
    const source = (e) => app.stage.menu(e.currentTarget, [{ icon: 'camera', label: '鏡頭', on: rig.mode === 'cam', run: swap('cam', rig.front) }, { icon: 'monitor', label: '分享畫面', sub: canScreen() ? null : '這台裝置的瀏覽器不行，要用電腦', disabled: !canScreen(), on: rig.mode === 'screen', run: swap('screen') }, { icon: 'mic', label: '只有聲音', on: rig.mode === 'voice', run: swap('voice') }]);
    const end = async () => { if (gone || ending) return true; const n = here().length - 1; if (!(await app.stage.confirm({ title: '結束直播？', text: (n > 0 ? n + ' 個人還在看。' : '') + '留言' + (d().shots?.length ? '和照片' : '') + '會留在節目單裡。', ok: '結束', danger: true }))) return false; ending = true; try { await air.act('end'); return false; } catch (e) { fail(e); rig?.close(); return true; } };   // 結束成功的話，check() 會換到節目單
    const call = (p, on) => act('call', { p, on }), pass = app.run(async (p) => { await air.act('pass', { p }); if (p) app.toast('問了' + app.room.nameOf(p) + '，他答應就換他播'); });

    // ---------- 誰在這裡 ----------
    const people = () => {
      crowd = app.stage.sheet({ title: '誰在這裡', onClose: () => { crowd = null; }, body: () => { const seats = here(), hands = new Set(marks(item(), 'hand').map((m) => m.p)), v2 = d().voice || []; return [seats.length ? list(seats.map((x) => row({ key: x.p, person: who(x.p), title: name(x.p), sub: x.role === 'host' ? '主播' : x.role === 'voice' ? '開著麥克風' : v2.includes(x.p) ? '請他上麥了，等他打開麥克風' : hands.has(x.p) ? '舉手想說話' : '在看', end: boss() && x.p !== app.me ? iconBtn('more', '對' + name(x.p) + '做什麼', (e) => app.stage.menu(e.currentTarget, [v2.includes(x.p) ? { icon: 'mic-off', label: '請他下麥', run: () => call(x.p, false) } : { icon: 'mic', label: '請他上麥', run: () => call(x.p, true) }, { icon: 'radio', label: '把直播交給他', sub: '他答應之後才會換', run: () => pass(x.p) }])) : null }))) : h('p.so-lead', '現在沒有人在裡面。'), h('p.so-note', '最多 ' + MOST + ' 個人同時看。人多的時候主播的網路會比較吃力。'), (d().seen || []).length > seats.length ? section('來過的人', h('p.so-note', d().seen.filter((p) => !seats.some((x) => x.p === p)).slice(0, 20).map(name).join('、'))) : null]; } });
    };

    // ---------- 畫 ----------
    const card = (k, pic, text, sub, ...b) => h('div.live-card', { key: k }, pic, h('span', h('b', text), sub && h('small', sub)), h('div', ...b));
    const drawTop = () => { const x = item(), n = here().filter((q) => q.role !== 'host').length, on = x?.state === 'on'; paint(top, iconBtn('chevron-left', '返回', () => app.stage.back()), h('div.ti', h('b.so-clip', { 'data-no-hans': '' }, x ? titleOf(app, x) : ''), h('p', on ? h('i.lamp', { class: boss() && 'mine' }) : null, h('span.clock', { keep: true }), boss() && h('span', '你在直播'))), h('button.n', { onclick: people, 'aria-label': n + ' 個人在看' }, icon('users'), String(n)), app.more(() => [boss() && { icon: 'edit', label: '改標題', run: async () => { const t = await app.stage.ask({ title: '標題', value: x.title, max: 40, ok: '改好了' }); if (t != null) act('set', { title: t }); } }, boss() && { icon: 'log-out', label: '結束直播', bad: true, run: async () => { if (await end()) v.close(); } }, !boss() && on && air.live && { icon: 'lock', label: air.only ? '改回直接連線' : '只走中繼', sub: air.only ? '畫面會快一點' : '主播不會知道你的網路位址，畫面會慢一點', run: async () => { air.only = !air.only; pref.set({ ...pref.get(), only: air.only }); await again(); draw(); } }, !boss() && app.lead && on && { icon: 'circle-x', label: '結束這場直播', sub: '你是管理者', bad: true, run: async () => { if (await app.stage.confirm({ title: '結束這場直播？', text: '主播和看的人都會離開。', ok: '結束', danger: true })) act('end'); } }].filter(Boolean))); clock(); };
    const drawMid = () => {
      const x = item(), on = x?.state === 'on', p = air.host, h0 = host(), me = boss(), m = mode(), covered = me ? !rig?.camOn && m !== 'voice' : !!d().off && m !== 'voice', lateHost = !me && air.seats.some((q) => q.role === 'host' && q.late), seen = me ? !!rig?.video && rig.camOn : p?.state === 'up' && p.stream.getVideoTracks().some((t) => !t.muted) && !covered && m !== 'voice'; let node = null, wild = false;
      const plain = (a, t, sub, ...b) => h('div.live-plain', a && avatar(who(a), 72), t && h('b', t), sub && h('p', sub), b.some(Boolean) ? h('div.go', ...b) : null);
      if (!on) node = plain(null, x ? '還沒開始' : '這一場已經拿掉了'); else if (!me && !canWatch()) node = plain(h0, '', '這個瀏覽器不能看直播，換 Safari 或 Chrome 打開。留言看得到。'); else if (!me && minor()) node = plain(h0, '', '受保護的帳號不能進直播，留言看得到。');
      else if (!me && ctx.locked) node = plain(h0, '', ctx.locked); else if (!me && full) node = plain(h0, full.trim() ? '' : '沒有連上', full.trim(), btn(moved ? '改到這裡' : '再試一次', app.run(() => { moved = false; return get(); }))); else if (!me && (joining || !p)) { wild = true; node = plain(null, '', lateHost ? app.room.nameOf(h0) + '斷線了，等一下看他回不回來。' : '接上' + (h0 === app.me ? '' : app.room.nameOf(h0) + '那邊') + '中…'); }
      else if (!me && p.state === 'bad') { wild = true; node = plain(null, '畫面傳不過來', air.only ? '中繼沒有接通，過一下再試。' : '你們兩邊的網路擋住了直接連線，換一個網路再試。', btn('再試一次', app.run(get))); } else if (!me && blocked) node = plain(h0, '', '', btn('點一下開始看', () => { blocked = false; [video, ...screens.a].forEach((el) => { if (el.srcObject) play(el); }); draw(); }, { kind: 'main', icon: 'play' }));
      else if (!me && p.state !== 'up') { wild = true; node = plain(null, '', p.state === 'weak' ? '訊號不穩，正在重新接上…' : '接上' + app.room.nameOf(h0) + '那邊中…'); } else if (m === 'voice') node = h('div.live-plain', needle.el, avatar(who(h0), 64), h('b', name(h0)), h('p', (me ? !rig.micOn : d().mic === false) ? '麥克風關著' : '只有聲音'));
      else if (covered) node = plain(h0, me ? '鏡頭關著' : app.room.nameOf(h0) + '先離開畫面一下', me ? '大家只聽得到聲音。' : d().mic === false ? '' : '聲音還在。'); else if (!seen && !me) { wild = true; node = plain(null, '', '等畫面傳過來…'); }
      root.classList.toggle('seen', seen); root.classList.toggle('wild', wild); root.classList.toggle('mine', me); paint(mid, node);
    };
    const drawCards = () => {
      const x = item(), on = x?.state === 'on', seats = here(), v2 = d().voice || [], me = boss(), out = [], talkers = seats.filter((q) => q.role === 'voice');
      if (on && me) { for (const m of marks(x, 'hand')) if (seats.some((q) => q.p === m.p) && !v2.includes(m.p) && out.length < 3) out.push(card('h' + m.p, avatar(who(m.p), 34), name(m.p) + '舉手', '想說話', btn('請上麥', () => call(m.p, true), { small: true, kind: 'main' }))); if (d().next) out.push(card('next', avatar(who(d().next), 34), '等' + app.room.nameOf(d().next) + '接手', null, btn('取消', () => pass(null), { small: true }))); for (const p of v2) if (!talkers.some((q) => q.p === p) && seats.some((q) => q.p === p)) out.push(card('v' + p, avatar(who(p), 34), '等' + name(p) + '打開麥克風', null, btn('取消', () => call(p, false), { small: true }))); }
      if (on && !me && air.live && d().next === app.me) out.push(card('take', avatar(who(host()), 34), app.room.nameOf(host()) + '想把直播交給你', '接手之前會先問你要用什麼播', btn('先不要', () => pass(null), { small: true }), btn('接手', take, { small: true, kind: 'main' })));
      if (on && !me && role() === 'watch' && v2.includes(app.me)) out.push(card('up', avatar(who(host()), 34), app.room.nameOf(host()) + '請你上麥', '接下來會問麥克風的權限', btn('先不要', () => call(app.me, false), { small: true }), btn('打開麥克風', speak, { small: true, kind: 'main' })));
      if (talkers.length) out.push(h('div.live-voices', { key: 'voices' }, talkers.map((q) => h('button', { key: q.p, class: q.p === app.me && 'me', 'aria-label': name(q.p) + '開著麥克風', onclick: (e) => (q.p === app.me ? app.stage.menu(e.currentTarget, [{ icon: 'mic-off', label: '放下麥克風', run: () => quiet() }]) : me ? app.stage.menu(e.currentTarget, [{ icon: 'mic-off', label: '請' + name(q.p) + '下麥', run: () => call(q.p, false) }]) : people()) }, avatar(who(q.p), 24), h('span', q.p === app.me ? '你的麥克風開著' : name(q.p)), icon('mic')))));
      paint(cards, out);
    };
    const drawTools = () => { const k = (glyph, label, sub, fn, x = {}) => h('button.live-key', { key: sub, class: [x.off && 'off', x.on && 'on'], 'aria-label': label, 'aria-pressed': x.on == null && x.off == null ? null : String(!!(x.on ?? !x.off)), onclick: fn, disabled: !!x.no }, icon(glyph), h('small', sub)); if (!boss() || !rig) { paint(tools, null); return; } const m = rig.mode;
      paint(tools, k(rig.micOn && rig.hasMic ? 'mic' : 'mic-off', rig.micOn ? '關麥克風' : '開麥克風', '麥克風', mute, { off: !rig.micOn || !rig.hasMic, no: !rig.hasMic }), m !== 'voice' ? k(rig.camOn ? 'video' : 'video-off', rig.camOn ? '先關掉畫面' : '打開畫面', '畫面', hide, { off: !rig.camOn }) : null, m === 'cam' ? k('rotate', '換前後鏡頭', '翻轉', swap('cam', !rig.front)) : null, k(m === 'screen' ? 'monitor' : m === 'voice' ? 'radio' : 'camera', '換成別的來源', '來源', source), m !== 'voice' ? k('image-plus', '留一張畫面', '留一張', snap, { no: (d().shots?.length || 0) >= 6 }) : null); };
    const drawSays = () => { const all = says(s, id), show = all.slice(-120), k = show.map((m) => m.id + m.ver + m.marks.length).join(); if (k === key) return; key = k; const low = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; paint(inner, all.length > show.length && h('p.old', { key: 'old' }, '前面還有 ' + (all.length - show.length) + ' 則'), show.map((m) => sayLine(app, s, m))); if (low || Date.now() - away > 8000) talk.scrollTop = talk.scrollHeight; };
    const post = (body) => { away = 0; return s.add('say', { parent: id, body: body.slice(0, 200), pos: Math.round(secs()) }).catch((e) => { keep.set(body); const i = say.querySelector('input'); if (i && !i.value) i.value = body; fail(e); }); }, keep = cache('live.say.' + id);
    const drawSay = () => { say.hidden = !!ctx.locked; if (sayNode) { const b = sayNode.querySelector('.hand'), on = !!myMark(item(), 'hand'), may = !boss() && role() === 'watch' && !(d().voice || []).includes(app.me); b.hidden = !may; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? '把手放下' : '舉手想說話'); return; }
      const input = h('input', { value: keep.get() || '', maxlength: 200, placeholder: '說點什麼', 'aria-label': '留言', enterkeyhint: 'send', autocomplete: 'off', oninput: () => keep.set(input.value) }); sayNode = h('form', { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (!t) return; input.value = ''; keep.drop(); post(t); } }, h('button.hand', { type: 'button', onclick: app.run(async () => { const on = !!myMark(item(), 'hand'); await s.mark(id, 'hand', on ? null : true); if (!on) app.toast('舉手了，主播會看到'); drawSay(); }) }, icon('hand')), input, h('button', { type: 'submit', 'aria-label': '送出' }, icon('send'))); say.replaceChildren(sayNode); drawSay(); };
    const clock = () => { const el = top.querySelector('.clock'), x = item(), t = x?.state === 'on' ? time.track(secs()) : ''; if (el && el.textContent !== t) el.textContent = t; };
    const check = () => { const x = item(); if (gone || (x && x.state !== 'done')) return; gone = true; stop(voice); rig?.close(); queueMicrotask(() => { if (!v.alive) return; v.ask = null; v.close(); if (x) program(ctx, id); else app.toast('這一場已經拿掉了。'); }); };
    const draw = () => { if (!v.alive) return; check(); if (gone) return; settle(); wire(); shape(); drawTop(); drawMid(); drawCards(); drawTools(); drawSays(); drawSay(); sound(); crowd?.redraw(); };
    // ---------- 音量：只有聲音的時候看指針，其他時候是主播自己的收音格 ----------
    const sound = () => { const t = boss() ? rig?.voice?.getAudioTracks()[0] : mode() === 'voice' ? air.host?.stream.getAudioTracks()[0] : null; root.classList.toggle('lv', boss() && mode() !== 'voice' && !!t); if (t !== lvOf) { lvOf = t; lv?.stop(); lv = t ? meter(t) : null; } loop(); };
    const loop = () => { cancelAnimationFrame(raf); if (!v.alive || !lv || document.hidden) return; const x = boss() && !rig?.micOn ? 0 : lv.read(); if (mode() === 'voice') needle.set(x); else lamps.set(x); if (CALM) { clearTimeout(slow); slow = setTimeout(loop, 400); } else raf = requestAnimationFrame(loop); };
    const size = () => { const two = v.el.offsetWidth >= 700; if (two !== side) { side = two; v.el.classList.toggle('live-two', two); } };

    v.title(titleOf(app, item() || { data: {}, author: app.me })); v.draw(() => root); const ro = new ResizeObserver(size); ro.observe(v.el); size(); tell = draw;
    lost = (e) => { if (!v.alive) return; if (e.code === 'LINK_FULL') { full = '六個位子都有人了。先在這裡看留言，有人離開就能進來。'; draw(); return; } if (e.code === 'LINK_TOO_LATE' || e.code === 'LINK_GONE') { s.sync().catch(() => {}).then(draw); return; } if (e.code !== 'LINK_MOVED') fail(e); rig?.close(); rig = null; stop(voice); voice = null; moved = e.code === 'LINK_MOVED'; full = moved ? '你在另一個畫面進來了，這邊先停著。' : ' '; draw(); };
    v.guard(async () => (boss() && !gone ? end() : true)); v.on(s.on(() => { draw(); air.poke(); }));
    const beat = () => { clearTimeout(tick); if (!v.alive) return; clock(); tick = setTimeout(beat, 1000); }; beat();
    // 切到別的畫面：鏡頭和麥克風先停，回來自己接上；分享畫面照樣
    const see = () => { const off = document.hidden; if (rig && boss()) { rig.rest(off); if (rig.mode === 'cam' && rig.camOn) act('set', { off }); } if (voice) for (const t of voice.getAudioTracks()) t.enabled = !off; if (!off) { air.poke(); loop(); draw(); } }; document.addEventListener('visibilitychange', see);
    const bye = () => { rig?.close(); stop(voice); air.leave(air.role === 'host').catch(() => {}); }, park = (e) => { if (e.detail?.reopening) return; gone = true; bye(); v.ask = null; v.close(); }; window.addEventListener('pagehide', bye); window.addEventListener('wos:park', park); document.addEventListener('yw:owner-leaving', bye);
    v.on(() => { ro.disconnect(); clearTimeout(tick); clearTimeout(slow); cancelAnimationFrame(raf); lv?.stop(); document.removeEventListener('visibilitychange', see); window.removeEventListener('pagehide', bye); window.removeEventListener('wos:park', park); document.removeEventListener('yw:owner-leaving', bye); tell = () => {}; bye(); for (const el of [video, ...screens.a]) { el.pause(); el.srcObject = null; } });
    draw(); if (!o.rig && item()?.state === 'on' && canWatch() && !minor() && !ctx.locked) get(); else if (!o.rig) { joining = false; draw(); }
  });
  return page;
}
