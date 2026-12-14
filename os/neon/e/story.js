/* 新霓市・劇情引擎
   故事資料包（neon/e/s-*.js）push 到 window.NEON_STORIES；格式見 docs/neon-city/entry-story.md。
   這支負責：季節曆、條件判斷、觸發（走進房間／碰物件／找人說話／手機訊息／回家）、過場演出（指揮 venue.js 的舞台）、
   對話框與選項、分支結果、故事手帳、共同回憶、城市紀事、每日委託、心願、NPC 主動傳訊與邀約。
   原則：故事可以錯過、可以晚點再遇到，不會把人生路線鎖死；也不替玩家編造沒發生過的事。 */
(() => {
  'use strict';
  const N = () => window.NNC, NV = () => window.NEON_VENUES;
  const L = () => N().life();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const arr = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const money = v => 'N¥ ' + Math.round(v).toLocaleString('en-US');
  const short = n => String(n || '').split('・')[0];
  const hashS = s => { let x = 2166136261; for (const ch of String(s)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; return x; };
  const hh = x => { x = ((x % 24) + 24) % 24; return (x | 0) + ':' + (x % 1 ? '30' : '00'); };
  function h(tag, attrs, kids) { const e = document.createElement(tag); if (attrs) for (const k of Object.keys(attrs)) { const val = attrs[k]; if (val == null || val === false) continue; if (k === 'text') e.textContent = val; else if (k.startsWith('on')) e.addEventListener(k.slice(2), val); else e.setAttribute(k, val === true ? '' : val); } for (const c of [].concat(kids || [])) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
  const STAT = { energy: '體力', hunger: '飽足', mood: '心情', hygiene: '清潔' };
  const SKILL = { music: '音樂', dance: '舞蹈', act: '演技', cook: '料理', art: '美術', photo: '攝影', code: '程式', biz: '商業', read: '學識', garden: '園藝', fit: '體能', craft: '手作', work: '工作', game: '遊戲', style: '時尚', care: '照護', social: '社交' };
  const DNAME = { center: '中央區', alley: '舊巷區', academy: '學院區', harbor: '星港娛樂區', green: '綠帶住宅區', seawall: '海堤區' };
  const WX = { clear: '晴', rain: '雨', fog: '霧' };
  const KIND = { main: ['主線', 'MAIN STORY'], side: ['支線', 'SIDE STORY'], bond: ['人物', 'BOND'], festival: ['節慶', 'FESTIVAL'], request: ['委託', 'REQUEST'], city: ['城市', 'CITY'] };

  /* ---------- 季節曆：一季 14 天、一年 56 天，第 1 天是春 1 日週一 ---------- */
  const SEASONS = [{ k: 'spring', n: '春', t: '櫻花都市', tree: '#F2A6C8' }, { k: 'summer', n: '夏', t: '盛夏光譜', tree: '#4FA36B' }, { k: 'autumn', n: '秋', t: '南瓜夜城', tree: '#E08A3C' }, { k: 'winter', n: '冬', t: '雪夜霓虹', tree: '#C8D4E0' }];
  const SLEN = 14, YLEN = SLEN * 4, WD = '一二三四五六日';
  const cal = day => { const d0 = Math.max(1, (day == null ? L().day : day) | 0) - 1, si = Math.floor(d0 / SLEN) % 4; return { y: Math.floor(d0 / YLEN) + 1, si, s: SEASONS[si].k, sn: SEASONS[si].n, st: SEASONS[si].t, dn: d0 % SLEN + 1, wd: d0 % 7 }; };
  const dayLabel = day => { const c = cal(day); return c.sn + ' ' + c.dn + ' 日・週' + WD[c.wd]; };
  const dayOf = (y, si, dn) => (y - 1) * YLEN + si * SLEN + dn;                  // 某年某季某日是第幾天
  const nextDay = (si, dn) => { const c = cal(), today = L().day; let d = dayOf(c.y, si, dn); if (d < today) d += YLEN; return d; };

  /* ---------- 資料索引 ---------- */
  const IDX = { ok: false, stories: [], byId: {}, beats: [], at: {}, npc: {}, msgs: [], homes: [], cast: {}, texts: {}, bdays: {}, asks: {}, hang: {}, says: [], fests: [] };
  function index() {
    if (IDX.ok) return IDX; IDX.ok = true;
    for (const pk of window.NEON_STORIES || []) {
      if (!pk) continue;
      if (pk.items) { const nv = NV(); for (const k of Object.keys(pk.items)) { if (nv && nv.items) nv.items()[k] = Object.assign({}, pk.items[k]); try { if (N() && N().item) N().item(k, pk.items[k].n); } catch (e) { /* 略過 */ } } }
      Object.assign(IDX.cast, pk.cast || {}); Object.assign(IDX.texts, pk.texts || {}); Object.assign(IDX.bdays, pk.birthdays || {}); Object.assign(IDX.hang, pk.hang || {});
      for (const k of Object.keys(pk.asks || {})) IDX.asks[k] = (IDX.asks[k] || []).concat(pk.asks[k]);
      for (const q of pk.says || []) IDX.says.push(q);
      for (const st of pk.stories || []) {
        if (!st || !st.id || IDX.byId[st.id]) continue; IDX.byId[st.id] = st; IDX.stories.push(st); st.kind = st.kind || 'side'; st.beats = st.beats || [];
        st.beats.forEach((b, i) => {
          b.s = st; b.key = st.id + '/' + b.id; b.i = i; b.at = b.at || {}; if (b.after === undefined) b.after = i ? st.beats[i - 1].id : null;
          b.trig = b.trig || (b.msg ? 'msg' : b.at.npc ? 'talk' : b.at.obj ? 'obj' : b.at.vid ? 'enter' : b.at.home ? 'home' : 'none'); IDX.beats.push(b);
          if (b.trig === 'msg') IDX.msgs.push(b); else if (b.trig === 'home') IDX.homes.push(b);
          else if (b.trig === 'talk') (IDX.npc[b.at.npc] || (IDX.npc[b.at.npc] = [])).push(b);
          else if (b.at.vid) { const k = b.at.did + '/' + b.at.vid; (IDX.at[k] || (IDX.at[k] = [])).push(b); }
        });
        if (st.fest) IDX.fests.push(st);
      }
    }
    return IDX;
  }

  /* ---------- 存檔：全部放在 life.story ---------- */
  let VER = 0;                                                          // 狀態變了就 +1，標記快取用
  function S() {
    const l = L(); if (!l.story || typeof l.story !== 'object' || Array.isArray(l.story)) l.story = {}; const s = l.story;
    for (const k of ['b', 'f', 'e', 'n', 'c']) if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {};
    for (const k of ['mem', 'hist', 'q', 'req']) if (!Array.isArray(s[k])) s[k] = [];
    return s;
  }
  const played = key => S().b[key];
  const meName = () => { const a = N().look ? N().look() : null; return (a && a.name) || '你'; };
  const fmt = t => String(t == null ? '' : t).replace(/\{me\}/g, meName()).replace(/\{home\}/g, DNAME[L().district] || '這一區').replace(/\{season\}/g, cal().sn);

  /* ---------- 條件 ----------
     回傳 '' ＝成立。開頭是「~」的原因不給玩家看（前面的事還沒發生這一類），其他的是玩家可以自己處理的（時間、天氣、熟悉度、物品）。 */
  function inHour(r, hr) { const a = r[0], b = r[1]; if (b > 24) return hr >= a || hr < b - 24; return a <= b ? hr >= a && hr < b : hr >= a || hr < b; }
  function test(w) {
    if (!w) return ''; const l = L(), s = S(), c = cal(l.day), hr = l.min / 60, nv = NV();
    if (w.day != null) { const a = Array.isArray(w.day) ? w.day[0] : w.day, b = Array.isArray(w.day) ? w.day[1] : Infinity; if (l.day < a) return '~第 ' + a + ' 天之後'; if (l.day > b) return '~已經錯過了'; }
    if (w.since) { const d = played(w.since[0]); if (!d) return '~還有前面的事沒發生'; if (l.day - d < w.since[1]) return '~再過 ' + (w.since[1] - (l.day - d)) + ' 天'; }
    if (w.flag) for (const k of arr(w.flag)) if (!s.f[k]) return '~還有前面的事沒發生';
    if (w.nflag) for (const k of arr(w.nflag)) if (s.f[k]) return '~已經走了另一條路';
    if (w.done) for (const k of arr(w.done)) if (!(k.includes('/') ? s.b[k] : s.e[k])) return '~還有前面的事沒發生';
    if (w.ndone) for (const k of arr(w.ndone)) if (k.includes('/') ? s.b[k] : s.e[k]) return '~已經發生過了';
    if (w.end) for (const sid of Object.keys(w.end)) if (!s.e[sid] || !arr(w.end[sid]).includes(s.e[sid].id)) return '~那件事是另一種結局';
    if (w.season != null && !arr(w.season).includes(c.s)) return '~要等到' + arr(w.season).map(k => (SEASONS.find(x => x.k === k) || {}).n).join('／') + '天';
    if (w.dn != null && !arr(w.dn).includes(c.dn)) return '~日子還沒到';
    if (w.vflag) for (const k of arr(w.vflag)) if (!nv.flag(k)) return w.hint || '還有事情要先在城裡完成';
    if (w.nvflag) for (const k of arr(w.nvflag)) if (nv.flag(k)) return '~已經完成了';
    if (w.visits) for (const k of Object.keys(w.visits)) { const p = k.split('/'); if (nv.visits(p[0], p[1]) < w.visits[k]) return '~還沒去過那裡'; }
    if (w.met != null && nv.met() < w.met) return '~再多認識一些人';
    if (w.wd != null && !arr(w.wd).includes(c.wd)) return '要等到週' + arr(w.wd).map(i => WD[i]).join('、');
    if (w.hour && !inHour(w.hour, hr)) return hh(w.hour[0]) + '～' + hh(w.hour[1]) + ' 之間才行';
    if (w.wx && !arr(w.wx).includes(l.weather)) return '要等' + arr(w.wx).map(k => WX[k]).join('或') + '天';
    if (w.nwx && arr(w.nwx).includes(l.weather)) return '等' + WX[l.weather] + '停了再說';
    if (w.fr) for (const k of Object.keys(w.fr)) if (nv.frOf(k) < w.fr[k]) return '和' + short(k) + '再熟一點（要到「' + nv.frName(w.fr[k]) + '」）';
    if (w.item) for (const k of Object.keys(w.item)) if ((l.inv[k] || 0) < w.item[k]) return '需要「' + nv.itemName(k) + '」' + (w.item[k] > 1 ? '×' + w.item[k] : '');
    if (w.skill) for (const k of Object.keys(w.skill)) if (((l.skill || {})[k] || 0) < w.skill[k]) return (SKILL[k] || k) + ' Lv' + w.skill[k] + ' 以上';
    if (w.money != null && l.money < w.money) return '需要 ' + money(w.money);
    if (w.st) for (const k of Object.keys(w.st)) if ((l.st[k] || 0) < w.st[k]) return STAT[k] + '要 ' + w.st[k] + ' 以上';
    return '';
  }
  /* 前置（上一段、整條故事的開啟條件）都滿足了嗎？不看時間地點這類當下條件 */
  function ready(b) {
    const s = S(), at = s.b[b.key];
    if (at && (!b.rep || L().day - at < (b.rep === true ? 1 : b.rep))) return false;
    if (s.e[b.s.id] && !b.epi) return false;
    const af = arr(b.after); if (af.length && !af.some(id => s.b[b.s.id + '/' + id])) return false;
    if (b.s.when && !s.n[b.s.id] && test(b.s.when)) return false;
    return true;
  }
  const why = b => (ready(b) ? test(b.when) : '~');
  const avail = b => ready(b) && !test(b.when);
  const tagOf = b => (KIND[b.s.kind] || KIND.side)[1];

  /* ---------- 人物：場所裡的居民，或資料包 cast 裡的劇情人物 ---------- */
  const FACES = new Map();
  function person(who) {
    if (!who) return null; if (who === 'me') return { me: true, n: meName(), role: '', voice: L().voice || 'clear' };
    const c = index().cast[who], nv = NV(), e = !c && nv ? nv.npc(who) : null, p = c ? Object.assign({ n: who }, c) : e ? e.p : { n: who };
    const sp = nv && nv.npcSpec ? nv.npcSpec(p.n) : {}, x = hashS(p.n);
    const voice = p.voice || (sp.robot ? 'robot' : sp.elder ? 'mid' : sp.male ? ['deep', 'boy', 'mid'][x % 3] : ['clear', 'soft', 'genki'][x % 3]);
    return { p, n: short(p.n), role: p.n.split('・').slice(1).join('・'), voice };
  }
  function faceOf(who, ex) {
    const k = who + '|' + (ex || 'smile'); if (FACES.has(k)) return FACES.get(k); if (FACES.size > 48) FACES.clear();
    let c = null; try { const n = N(); if (who === 'me') c = n.face(null, ex); else { const q = person(who), a = NV().npcLook(q.p); c = a ? n.face(a, ex) : null; } } catch (e) { c = null; }
    FACES.set(k, c); return c;
  }

  /* ---------- 對話框 ---------- */
  const reduced = () => { try { return !!N().reduced(); } catch (e) { return false; } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const DLG = {
    el: null, host: null, next: null, keyH: null,
    open(host) {
      this.close(); this.host = host || document.body;
      this.el = h('div', { class: 'ns-dlg', role: 'dialog', 'aria-label': '劇情' }, [h('div', { class: 'ns-gain', 'aria-live': 'polite' }),
        h('div', { class: 'ns-box' }, [h('canvas', { class: 'ns-face', width: 256, height: 256, 'aria-hidden': 'true' }),
          h('div', { class: 'ns-body' }, [h('div', { class: 'ns-name' }, [h('b'), h('small')]), h('p', { class: 'ns-text', 'aria-live': 'polite' }), h('div', { class: 'ns-ch' })]),
          h('button', { class: 'ns-skip', type: 'button', text: '略過', 'aria-label': '略過這段對話，直接到下一個選擇', onclick: e => { e.stopPropagation(); if (RUN) RUN.skip = true; if (this.next) this.next(); } }), h('i', { class: 'ns-next', 'aria-hidden': 'true', text: '▼' })])]);
      this.el.addEventListener('click', () => { if (this.next) this.next(); });
      this.host.append(this.el);
      this.keyH = e => { if (!this.el || document.querySelector('.nm-game')) return; const k = e.key;
        if (k === 'Enter' || k === ' ' || k === 'e' || k === 'E' || k === 'ArrowRight') { if (this.next && !this.el.classList.contains('has-ch')) { e.preventDefault(); e.stopPropagation(); this.next(); } else if (k !== 'Enter' && k !== ' ') { e.preventDefault(); e.stopPropagation(); } }
        else if (/^[1-9]$/.test(k)) { const b = this.el.querySelectorAll('.ns-ch button')[+k - 1]; if (b) { e.preventDefault(); e.stopPropagation(); b.click(); } }
        else if (k === 'Escape' || /^Arrow|^[adwsADWS]$/.test(k)) { e.stopPropagation(); } };
      document.addEventListener('keydown', this.keyH, true);
    },
    close() { if (this.keyH) document.removeEventListener('keydown', this.keyH, true); this.keyH = null; this.next = null; if (this.el) this.el.remove(); this.el = null; const t = this.host && this.host.querySelector('.ns-title'); if (t) t.remove(); },
    lift() {                                               // 對話框蓋到房間下緣（人物的腳）時，把房間再往上抬一點；只增不減，免得畫面忽上忽下
      const root = this.host, box = this.el && this.el.querySelector('.ns-box'); if (!root || !root.classList || !root.classList.contains('nv-cut') || !box || box.hidden) return;
      const sg = root.querySelector('.nv-stage'), rm = root.querySelector('.nv-room'); if (!sg || !rm) return;
      const cur = parseFloat(root.style.getPropertyValue('--cut-lift')) || 0, slack = (sg.clientHeight - rm.offsetHeight) / 2, base = sg.getBoundingClientRect().top + slack + rm.offsetHeight;
      const need = Math.round(base - box.getBoundingClientRect().top + 8), next = Math.min(need, Math.round(slack + rm.offsetHeight * 0.3)); if (next > cur) root.style.setProperty('--cut-lift', next + 'px');
    },
    say(who, text, ex, op) {
      const el = this.el; if (!el) return Promise.resolve(); const q = person(who), box = el.querySelector('.ns-box'), fc = el.querySelector('.ns-face'), nm = el.querySelector('.ns-name'), tx = el.querySelector('.ns-text'), ch = el.querySelector('.ns-ch');
      ch.textContent = ''; el.classList.remove('has-ch'); el.classList.toggle('narr', !q); el.classList.toggle('me', !!(q && q.me)); box.hidden = false;
      if (q) { const c = faceOf(who, ex || 'smile'), g = fc.getContext('2d'); g.clearRect(0, 0, 256, 256); if (c) g.drawImage(c, 0, 0, 256, 256); fc.hidden = !c;
        nm.firstChild.textContent = (op && op.as) || q.n; nm.lastChild.textContent = op && op.as ? '' : q.role; nm.hidden = false; } else { fc.hidden = true; nm.hidden = true; }
      text = fmt(text); const chars = Array.from(text); tx.textContent = text; this.lift();
      return new Promise(res => {
        let k = 0, tm = 0, done = false;
        const fin = () => { clearInterval(tm); tx.textContent = text; done = true; el.classList.add('wait'); };
        this.next = () => { if (!done && !(RUN && RUN.skip)) { fin(); return; } clearInterval(tm); this.next = null; el.classList.remove('wait'); res(); };
        el.classList.remove('wait');
        if (RUN && RUN.skip) { tx.textContent = text; this.next = null; res(); return; }
        if (q) { try { N().voice(q.voice, text); } catch (e) { /* 沒聲音也沒關係 */ } }
        if (reduced()) fin(); else { tx.textContent = ''; tm = setInterval(() => { k += 1; tx.textContent = chars.slice(0, k).join(''); if (k >= chars.length) fin(); }, 26); }
      });
    },
    choose(opts) {
      const el = this.el; if (!el) return Promise.resolve(0); const ch = el.querySelector('.ns-ch'); ch.textContent = ''; el.classList.add('has-ch'); el.classList.remove('wait'); this.next = null; if (RUN) RUN.skip = false;
      return new Promise(res => {
        opts.forEach((o, i) => ch.append(h('button', { class: 'ns-opt', type: 'button', 'aria-disabled': o.why ? 'true' : 'false', onclick: e => { e.stopPropagation(); if (o.why) { try { N().sfx('error'); } catch (x) { /* 略過 */ } return; } try { N().sfx('click'); } catch (x) { /* 略過 */ } ch.textContent = ''; el.classList.remove('has-ch'); res(i); } },
          [h('kbd', { text: i + 1, 'aria-hidden': 'true' }), h('span', { text: fmt(o.t) }), o.why ? h('em', { text: o.why }) : o.note ? h('small', { text: o.note }) : null])));
        this.lift();
        const b = ch.querySelector('button:not([aria-disabled="true"])'); if (b) setTimeout(() => { try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 30);
      });
    },
    async title(o) {
      if (!this.el || (RUN && RUN.skip)) return; const box = this.el && this.el.querySelector('.ns-box'); if (box) box.hidden = true;
      const t = h('div', { class: 'ns-title' + (o.ending ? ' ending' : ''), role: 'status' }, [h('small', { text: o.kicker || '' }), h('b', { text: fmt(o.t) }), o.sub ? h('span', { text: fmt(o.sub) }) : null]); this.host.append(t);
      try { N().sfx(o.ending ? 'confirm' : 'ring'); } catch (e) { /* 略過 */ }
      await new Promise(res => { const tm = setTimeout(res, reduced() ? 1400 : 2400); t.addEventListener('click', () => { clearTimeout(tm); res(); }); });
      t.remove(); if (box) box.hidden = false;
    },
    gain(list) { const el = this.el && this.el.querySelector('.ns-gain'); if (!el || !list.length) return; for (const [t, k] of list) { const c = h('span', { class: k || '', text: t }); el.append(c); setTimeout(() => c.remove(), 3200); } },
    async fade(out) { if (!this.el) return; let f = this.host.querySelector('.ns-fade'); if (!f) { f = h('div', { class: 'ns-fade', 'aria-hidden': 'true' }); this.host.append(f); } void f.offsetWidth; f.classList.toggle('on', !!out); await sleep(reduced() || (RUN && RUN.skip) ? 30 : 480); if (!out) f.remove(); }
  };

  /* ---------- 結果：錢、狀態、物品、旗標、熟悉度、回憶、紀事 ---------- */
  function effects(op, b) {
    const l = L(), s = S(), nv = NV(), out = [];
    if (op.fx) for (const k of Object.keys(op.fx)) { const d = op.fx[k];
      if (k === 'money') { l.money = Math.max(0, l.money + d); out.push([(d > 0 ? '+' : '−') + money(Math.abs(d)), d > 0 ? 'good' : 'bad']); }
      else if (STAT[k]) { const a = l.st[k]; l.st[k] = clamp(a + d, 0, 100); const r = Math.round(l.st[k] - a); if (r) out.push([STAT[k] + (r > 0 ? ' +' : ' ') + r, r > 0 ? 'good' : 'bad']); } }
    if (op.take) for (const k of Object.keys(op.take)) { l.inv[k] = Math.max(0, (l.inv[k] || 0) - op.take[k]); out.push(['交出 ' + nv.itemName(k), '']); }
    if (op.give) for (const k of Object.keys(op.give)) { l.inv[k] = (l.inv[k] || 0) + op.give[k]; out.push(['得到 ' + nv.itemName(k) + (op.give[k] > 1 ? '×' + op.give[k] : ''), 'item']); }
    if (op.skill) { l.skill = l.skill || {}; for (const k of Object.keys(op.skill)) { l.skill[k] = (l.skill[k] || 0) + op.skill[k]; out.push([(SKILL[k] || k) + ' +' + op.skill[k], 'good']); } }
    if (op.flag) for (const k of arr(op.flag)) s.f[k] = 1;
    if (op.unflag) for (const k of arr(op.unflag)) delete s.f[k];
    if (op.vflag) for (const k of arr(op.vflag)) nv.flag(k, 1);
    if (op.fr) for (const k of Object.keys(op.fr)) { const d = op.fr[k]; if (d > 0) { const r = nv.frAdd(k, d); out.push([short(k) + ' 熟悉度 +' + d, 'good']); for (const x of r.slice(1)) out.push([short(k) + x[0], x[1]]); } }
    if (op.mem) { const m = typeof op.mem === 'string' ? { t: op.mem } : op.mem; s.mem.push({ d: l.day, w: m.w || (b && b.s.who) || '', t: fmt(m.t), s: b ? b.s.id : '' }); if (s.mem.length > 120) s.mem.shift(); out.push(['多了一段回憶', 'item']); }
    if (op.hist) { s.hist.push({ d: l.day, t: fmt(op.hist) }); if (s.hist.length > 60) s.hist.shift(); out.push(['寫進城市紀事', 'item']); }
    if (op.log) N().log(fmt(op.log));
    if (op.know) for (const k of arr(op.know)) if (!s.n[k]) s.n[k] = l.day;
    if (op.later) for (const m of arr(op.later)) queue(m.f, m.t, m.d || 0, m.m);
    if (op.pass) N().pass(op.pass);
    if (out.length) { DLG.gain(out); if (RUN) RUN.gains.push(...out); }
    VER++;
  }
  /* 之後才會收到的訊息：d 天後（0＝今天稍晚）的 m 分（預設早上 8:30；今天的話是 40 分鐘後） */
  function queue(f, t, d, m) { const l = L(); S().q.push({ d: l.day + (d || 0), m: m != null ? m : d ? 510 : Math.min(1430, l.min + 40), f, t: fmt(t) }); }

  /* ---------- 演出 ---------- */
  let RUN = null;
  const stage = () => { const nv = NV(); return nv && nv.stage && nv.stage.on() ? nv.stage : null; };
  async function doOp(op, ctx) {
    const st = stage(), fast = RUN && RUN.skip;
    if (op.sfx) { try { N().sfx(op.sfx); } catch (e) { /* 略過 */ } }
    if (op.fade) await DLG.fade(op.fade === 'out');
    if (op.title) await DLG.title({ kicker: op.kicker || (KIND[ctx.b.s.kind] || KIND.side)[1], t: op.title, sub: op.sub });
    if (st) {
      if (op.enter) { const who = arr(op.enter), tos = arr(op.to), ws = [];                 // 從門口走進來：from 'L'／'R'，to＝要走到的位置（可給陣列，一人一個）
        who.forEach((nm, i) => { const q = person(nm); if (!q) return; if (!st.has(q.p.n)) st.add(q.p, op.from || 'L'); const x = tos[i] != null ? tos[i] : tos[0]; if (x != null) ws.push(st.walk(q.p.n, x, op.spd)); });
        if (!fast && !op.nowait) await Promise.all(ws); }
      if (op.place) for (const nm of Object.keys(op.place)) { const q = person(nm); if (q && !st.has(q.p.n)) st.add(q.p, op.place[nm]); }
      if (op.move) { const mq = op.move === 'me' ? null : person(op.move), nm = mq ? mq.p.n : 'me'; let x = op.to; if (mq && !st.has(nm)) { const ref = op.near ? st.x(op.near === 'me' ? 'me' : person(op.near).p.n) : +op.to; st.add(mq.p, (ref || 0) > st.width() / 2 ? 'R' : 'L'); } if (op.near) { const tx = st.x(op.near === 'me' ? 'me' : person(op.near).p.n); if (tx != null) x = tx + (op.gap != null ? op.gap : (st.x(nm) || 0) < tx ? -44 : 44); } const w = st.walk(nm, x, op.spd); if (!fast && !op.nowait) await w; }
      if (op.exit) { const ws = arr(op.exit).map(nm => { const q = person(nm); return q ? st.walk(q.p.n, op.to || 'L', op.spd || 90).then(() => st.remove(q.p.n)) : null; }); if (!fast && !op.nowait) await Promise.all(ws); }
      if (op.emote) { const who = op.on || op.who || 'me'; st.emote(who === 'me' ? 'me' : (person(who) || { p: { n: who } }).p.n, op.emote, op.ms); if (!fast && !op.t) await sleep(reduced() ? 200 : 650); }
      if (op.focus != null) st.focus(typeof op.focus === 'number' ? op.focus : st.x(op.focus === 'me' ? 'me' : person(op.focus).p.n) || 0);
      if (op.ex && op.who === 'me') st.expr(op.ex);
    }
    if (op.wait && !fast) await sleep(reduced() ? Math.min(200, op.wait) : op.wait);
    if (op.t != null) {
      if (st && op.who && op.who !== 'me') { const q = person(op.who); if (q && st.has(q.p.n)) st.focus(((st.x(q.p.n) || 0) + st.x('me')) / 2); }
      await DLG.say(op.who || '', op.t, op.ex, op);
    }
    effects(op, ctx.b);
    if (op.game) { if (ctx.dry) { ctx.score = ctx.gameScore != null ? ctx.gameScore : 100; return { sub: ctx.score >= (op.game.pass || 60) ? op.win : op.lose }; } const M = window.NEON_MINI; let r = null; if (DLG.host && DLG.host.querySelector('.ns-fade')) await DLG.fade(false); /* 黑幕會蓋住小遊戲：先淡入 */ try { DLG.el.hidden = true; r = M ? await M.play(op.game, { host: (st && st.root()) || DLG.host, title: op.game.title || ctx.b.s.n }) : { score: 100 }; } catch (e) { r = null; } if (DLG.el) DLG.el.hidden = false; const sc = r ? r.score : 0; ctx.score = sc; return { sub: sc >= (op.game.pass || 60) ? op.win : op.lose }; }
    if (op.ending) { const s = S(); s.e[ctx.b.s.id] = { id: op.ending, t: fmt(op.name || ''), d: L().day }; ctx.ended = true; await DLG.title({ kicker: 'ENDING', t: op.name || ctx.b.s.n, sub: op.sub || ctx.b.s.n, ending: true }); }
    if (op.ch) {
      const opts = op.ch.filter(o => !o.if || !test(o.if)).map(o => ({ o, t: o.t, note: o.note, why: o.need ? test(o.need).replace(/^~/, '') : '' }));
      if (!opts.length) return null; if (opts.every(x => x.why)) return null;
      const i = ctx.pick ? await ctx.pick(opts, op) : await DLG.choose(opts), o = opts[i].o; (ctx.path || (ctx.path = [])).push(o.t);
      effects(o, ctx.b);
      return { sub: o.then, go: o.go };
    }
    if (op.if) return !test(op.if) ? { sub: op.then, go: op.go } : { sub: op.else, go: op.elsego };
    if (op.go) return { go: op.go };
    if (op.end) return { go: '#end' };
    return null;
  }
  async function runScript(script, ctx) {
    const labels = {}; (script || []).forEach((op, i) => { if (op && op.label) labels[op.label] = i; });
    let i = 0, guard = 0;
    while (script && i < script.length && guard++ < 4000) {
      const op = script[i++]; if (!op) continue;
      const r = await doOp(op, ctx); if (!r) continue;
      let to = null;
      if (r.sub && r.sub.length) to = await runScript(r.sub, ctx);
      if (!to && r.go) to = r.go;
      if (to) { if (to === '#end') return '#end'; if (labels[to] != null) i = labels[to]; else return to; }
    }
    return null;
  }
  /* 播一段：b 是 beat。回傳 true＝播完了 */
  async function play(b, o) {
    if (RUN || !b) return false; o = o || {};
    const st = stage(), s = S(), l = L(), first = !s.n[b.s.id];
    RUN = { b, skip: !!(o.dry || o.fast), gains: [] }; const ctx = { b, pick: o.pick, dry: !!(o.dry || o.fast), gameScore: o.gameScore };   // dry＝不開畫面只跑結果；fast＝照常上舞台但不等人按（測試用）
    window.__nncHold = true;                                           // 演出中先不存檔，避免演到一半關掉、結果只記了一半
    try {
      if (!o.dry) { if (st) st.begin(); DLG.open(st ? st.root() : document.getElementById('s-city') || document.body); }
      if (first && b.s.kind !== 'request' && !o.dry && !b.quiet && !b.s.quiet) await DLG.title({ kicker: (KIND[b.s.kind] || KIND.side)[1], t: b.s.n, sub: b.s.who ? short(b.s.who) : '' });
      await runScript(b.scene || [], ctx);
      s.b[b.key] = l.day; if (!s.n[b.s.id]) s.n[b.s.id] = l.day;
      if (b.end && !s.e[b.s.id]) s.e[b.s.id] = { id: typeof b.end === 'string' ? b.end : 'done', t: '', d: l.day };
      if (b.do) effects(b.do, b);
      N().log('故事「' + b.s.n + '」' + (s.e[b.s.id] ? '告一段落' + (s.e[b.s.id].t ? '：' + s.e[b.s.id].t : '') : '有了新進展') + '。');
      bump('story');
    } catch (e) { if (window.console) console.error('[NEON_STORY]', b.key, e); }
    finally {
      RUN = null; window.__nncHold = false; VER++;
      if (!o.dry) { DLG.close(); const f = document.querySelector('.ns-fade'); if (f) f.remove(); if (st) st.end(); }
      try { N().save(); N().hud(); } catch (e) { /* 略過 */ }
      if (!o.dry) { tick(); const nv = NV(); if (nv && nv.stage && nv.stage.on()) nv.stage.refresh(); }
    }
    return true;
  }

  /* ---------- 觸發 ---------- */
  const hereBeats = (v, r) => (index().at[v.did + '/' + v.id] || []).filter(b => (b.at.room || 'main') === r.id);
  function actsOf(list) {
    const out = [];
    for (const b of list) { if (!ready(b)) continue; const w = test(b.when); if (w && w[0] === '~') continue; out.push({ t: fmt(b.label || '看看'), sub: b.s.n, tag: tagOf(b), why: w, run: () => play(b) }); }
    return out;
  }
  const objActs = (v, r, o) => actsOf(hereBeats(v, r).filter(b => b.trig === 'obj' && b.at.obj === o.id));
  function npcActs(v, r, q) {
    const name = q.p.n, out = actsOf((index().npc[name] || []).filter(b => !b.at.vid || (b.at.did === v.did && b.at.vid === v.id)));
    for (const c of S().req) {
      if (c.k === 'bring' && c.who === name) { const has = (L().inv[c.item] || 0) > 0; out.push({ t: '交付委託：' + NV().itemName(c.item), sub: '酬謝 ' + money(c.rw), tag: 'REQUEST', why: has ? '' : '還沒有「' + NV().itemName(c.item) + '」（' + c.vn + '買得到）', run: () => finishReq(c) }); }
      if (c.k === 'relay' && c.to === name) out.push({ t: '轉交' + short(c.who) + '託你帶的東西', sub: '酬謝 ' + money(c.rw), tag: 'REQUEST', why: '', run: () => finishReq(c) });
    }
    const iv = S().inv; if (iv && iv.who === name && iv.d === L().day && !iv.done && !iv.off) { const w = inHour(iv.hr, L().min / 60) ? '' : hh(iv.hr[0]) + ' 之後才約好'; out.push({ t: '赴約：' + iv.what, sub: '和' + short(name) + '約好的', tag: 'MEET', why: w, run: () => hangout(iv) }); }
    return out;
  }
  let MK = { k: '', v: {} };
  function marks(v, r) {
    const objs = {}, npcs = {};
    for (const b of hereBeats(v, r)) if (b.trig === 'obj' && avail(b)) objs[b.at.obj] = 1;
    for (const name of Object.keys(index().npc)) if (index().npc[name].some(b => (!b.at.vid || (b.at.did === v.did && b.at.vid === v.id)) && avail(b))) npcs[name] = 1;
    const s = S(); for (const c of s.req) { if (c.k === 'bring' && (L().inv[c.item] || 0) > 0) npcs[c.who] = 1; if (c.k === 'relay') npcs[c.to] = 1; }
    if (s.inv && s.inv.d === L().day && !s.inv.done && !s.inv.off && inHour(s.inv.hr, L().min / 60)) npcs[s.inv.who] = 1;
    return { objs, npcs };
  }
  /* 這間店現在有沒有可以推進的故事（街景名牌與列表上的小標記） */
  function venueMark(did, vid) {
    const l = L(), key = VER + ':' + l.day + ':' + Math.floor(l.min / 30); if (MK.k !== key) MK = { k: key, v: {} };
    const k = did + '/' + vid; if (MK.v[k] != null) return MK.v[k];
    let on = (index().at[k] || []).some(avail);
    if (!on) for (const name of Object.keys(index().npc)) { const bs = index().npc[name].filter(avail); if (!bs.length) continue; const w = NV().npcWhere(name); if (w && w.did === did && w.vid === vid && bs.some(b => !b.at.vid || (b.at.did === did && b.at.vid === vid))) { on = true; break; } }
    if (!on) { const s = S(), at = n => { const w = NV().npcWhere(n); return !!(w && w.did === did && w.vid === vid); }; on = s.req.some(c => (c.k === 'bring' && (l.inv[c.item] || 0) > 0 && at(c.who)) || (c.k === 'relay' && at(c.to))) || !!(s.inv && s.inv.d === l.day && !s.inv.done && !s.inv.off && at(s.inv.who)); }
    return (MK.v[k] = on);
  }
  function hereHint(v, r) {
    const fs = festToday(); if (fs && fs.fest.did === v.did && fs.fest.vid === v.id) return '今天是「' + fs.n + '」。' + (fs.fest.tip || '');
    const b = hereBeats(v, r).find(x => x.trig !== 'enter' && avail(x)) || (index().at[v.did + '/' + v.id] || []).find(avail);
    return b ? '故事｜' + b.s.n + (b.hint ? '：' + fmt(b.hint) : '') : '';
  }
  /* 走進房間：有「進門就發生」的段落就演 */
  function room(v, r, first) {
    if (RUN || window.__storyNoAuto) return; const b = hereBeats(v, r).find(x => x.trig === 'enter' && avail(x)); if (!b) return;
    setTimeout(() => { const st = stage(), at = st && st.here(); if (RUN || !at || at.vid !== v.id || at.room !== r.id || !avail(b)) return; play(b); }, first ? 650 : 420);
  }
  /* 回到家／到某一區的街上 */
  function arrive() {
    if (RUN || window.__storyNoAuto) return; const l = L(), s = S();
    if (s.go) { const g = s.go; s.go = null; setTimeout(() => { try { if (!RUN && NV() && !NV().active()) NV().open(g[0], g[1]); } catch (e) { /* 略過 */ } }, 500); return; }
    if (l.loc !== 'home') return;
    const b = index().homes.find(avail); if (!b) return;
    setTimeout(() => { if (RUN || L().loc !== 'home' || (NV() && NV().active()) || !avail(b) || document.querySelector('#s-city.in-story, #sheetWrap:not([hidden])')) return; try { N().sfx('door'); } catch (e) { /* 略過 */ } play(b); }, 900);
  }
  /* 場所裡每次改台詞：生日、約好的事、故事之後的反應 */
  function npcSay(name) {
    if (birthday(name)) return '今天是我生日。……你怎麼知道的？';
    const iv = S().inv; if (iv && iv.who === name && iv.d === L().day && !iv.done && !iv.off) return inHour(iv.hr, L().min / 60) ? '你來了！我正想著你會不會來。' : '說好的事，' + hh(iv.hr[0]) + ' 之後見。';
    const list = index().says.filter(q => q.npc === name && !test(q.when)); if (!list.length) return '';
    const q = list[list.length - 1]; return fmt(arr(q.t)[(L().day + hashS(name)) % arr(q.t).length]);
  }
  function birthday(name) { const b = index().bdays[name]; if (!b) return false; const c = cal(); return c.si === b[0] && c.dn === b[1]; }

  /* ---------- 計數、心願 ---------- */
  function bump(k, n) { const c = S().c; c[k] = (c[k] || 0) + (n || 1); wishHit(k); }
  const WISH = [
    ['eat', '吃一頓像樣的', l => l.st.hunger < 70], ['talk', '找個人聊聊天', () => true], ['new', '走進一間沒去過的店', () => true], ['game', '玩一場小遊戲', () => true],
    ['earn', '靠自己賺一筆錢', () => true], ['gift', '送別人一份小禮物', () => NV().met() > 0], ['learn', '學一點新東西', () => true], ['far', '去別的行政區走走', () => true],
    ['friend', '讓一段關係更進一步', () => NV().met() > 1], ['story', '把一件掛心的事往前推', () => index().stories.some(st => S().n[st.id] && !S().e[st.id])], ['req', '完成一件別人拜託的事', () => S().req.length > 0], ['buy', '買一樣喜歡的小東西', l => l.money >= 300]
  ];
  function wishes() { const s = S(), l = L(); if (!s.wish || s.wish.d !== l.day) { const pool = WISH.filter(w => { try { return w[2](l); } catch (e) { return false; } }), list = []; let x = hashS('w' + l.day + l.district); while (list.length < 3 && pool.length) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const w = pool.splice(x % pool.length, 1)[0]; list.push({ k: w[0], t: w[1], ok: 0 }); } s.wish = { d: l.day, list }; } return s.wish.list; }
  function wishHit(k) {
    const w = wishes().find(x => x.k === k && !x.ok); if (!w) return; w.ok = 1; const l = L(), s = S(); l.st.mood = clamp(l.st.mood + 6, 0, 100); s.c.wish = (s.c.wish || 0) + 1;
    try { N().toast('心願達成：' + w.t + '（心情 +6）'); N().log('完成了今天的心願「' + w.t + '」。'); N().hud(); } catch (e) { /* 略過 */ }
  }
  /* 場所引擎回報玩家做了什麼 */
  function acted(o) {
    VER++; const l = L();
    if (o.open) { if (o.first) bump('new'); if (o.open.did !== l.district) bump('far'); return; }
    if (o.talk) { bump('talk'); return; }
    if (o.gift) { bump('gift'); return; }
    if (o.frUp) { bump('friend'); return; }
    if (o.a) { const a = o.a; if (a.game) bump('game'); if (a.earn && o.pass) { bump('earn'); const c = S().req.find(q => q.k === 'help' && q.did === o.v.did && q.vid === o.v.id); if (c) setTimeout(() => finishReq(c), 900); }
      if (a.skill) bump('learn'); if (a.fx && a.fx.hunger > 0) bump('eat'); if (a.cost && a.give) bump('buy'); }
  }

  /* ---------- 每日委託：帶東西、去幫忙、幫忙轉交 ---------- */
  let BUY = null;
  function buyables() {
    if (BUY) return BUY; BUY = []; const all = NV().all(), items = NV().items();
    for (const did of Object.keys(all)) for (const v of all[did]) for (const r of v.rooms) for (const o of r.objs) for (const a of o.acts || []) {
      if (!a.cost || !a.give || a.game || a.take || r.need || (a.need && (a.need.flag || a.need.item || a.need.skill || a.need.state != null))) continue;
      const ks = Object.keys(a.give); if (ks.length !== 1 || !items[ks[0]] || !items[ks[0]].eat || a.cost > 400) continue; BUY.push({ item: ks[0], did, vid: v.id, vn: v.n, cost: a.cost });
    }
    return BUY;
  }
  function hasEarn(did, vid) { const v = (NV().all()[did] || []).find(x => x.id === vid); return !!(v && v.rooms.some(r => r.objs.some(o => (o.acts || []).some(a => a.earn && !(a.need && a.need.flag))))); }
  function newReq(rnd) {
    const nv = NV(), s = S(), l = L(); let names = nv.metNames ? nv.metNames() : []; names = names.filter(n => nv.npc(n) && !s.req.some(c => c.who === n)); if (!names.length) return null;
    const who = names[rnd() % names.length], e = nv.npc(who), roll = rnd() % 100, id = 'r' + l.day + '_' + (rnd() % 997);
    const custom = (index().asks[who] || []).filter(a => !a.when || !test(a.when));
    if (custom.length && roll < 55) { const a = custom[rnd() % custom.length], b = buyables().find(x => x.item === a.item); if (b) return { id, k: 'bring', who, item: a.item, vn: b.vn, did: b.did, rw: a.rw || Math.round((b.cost * 2 + 60) / 10) * 10, d: l.day, due: l.day + 3, t: a.t, thx: a.thx || '' }; }
    if (roll < 62) { const pool = buyables().filter(b => !(b.did === e.did && b.vid === e.vid) && b.item !== 'snack' && b.item !== 'drink'), near = pool.filter(b => b.did === e.did), b = (near.length && rnd() % 3 ? near : pool)[rnd() % Math.max(1, (near.length && rnd() % 3 ? near : pool).length)]; if (!b) return null;
      const T = ['可以幫我帶一份{item}嗎？{vn}買得到。今天走不開。', '突然好想吃{item}……你有路過{vn}的話，幫我帶一份好嗎？', '{vn}的{item}，我念了好幾天了。能拜託你嗎？錢我另外算給你。'];
      return { id, k: 'bring', who, item: b.item, vn: b.vn, did: b.did, rw: Math.round((b.cost * 2 + 60) / 10) * 10, d: l.day, due: l.day + 3, t: T[rnd() % T.length].replace('{item}', nv.itemName(b.item)).replace('{vn}', DNAME[b.did] + '的' + b.vn) }; }
    if (roll < 84 && hasEarn(e.did, e.vid)) return { id, k: 'help', who, did: e.did, vid: e.vid, vn: e.vn, rw: 160, d: l.day, due: l.day + 2, t: ['這兩天' + e.vn + '人手不夠，你有空能來幫忙一班嗎？', e.vn + '忙不過來了。來幫個忙吧，不會讓你白做。'][rnd() % 2] };
    const others = (nv.metNames ? nv.metNames() : []).filter(n => n !== who && nv.npc(n)); if (!others.length) return null; const to = others[rnd() % others.length], te = nv.npc(to);
    return { id, k: 'relay', who, to, vn: te.vn, did: te.did, rw: 120, d: l.day, due: l.day + 3, t: '有個東西想請你順路帶給' + short(to) + '，' + DNAME[te.did] + te.vn + '那位。不急，這幾天有經過再說。' };
  }
  function finishReq(c) {
    const s = S(), l = L(), nv = NV(), i = s.req.indexOf(c); if (i < 0) return; s.req.splice(i, 1);
    if (c.k === 'bring') l.inv[c.item] = Math.max(0, (l.inv[c.item] || 0) - 1);
    l.money += c.rw; s.c.reqDone = (s.c.reqDone || 0) + 1; nv.frAdd(c.who, 2); if (c.k === 'relay') nv.frAdd(c.to, 1);
    const thx = c.thx || ['太好了，謝謝你！這是說好的酬謝。', '幫大忙了。下次換我幫你。', '你真的去了啊……謝謝，我記著了。'][hashS(c.id) % 3];
    N().log('完成' + short(c.who) + '的委託' + (c.k === 'bring' ? '：帶了一份' + nv.itemName(c.item) : c.k === 'help' ? '：去' + c.vn + '幫忙' : '：把東西轉交給' + short(c.to)) + '，收到 ' + money(c.rw) + '。');
    if (c.k !== 'bring') N().msg(short(c.who), thx + '（酬謝 ' + money(c.rw) + ' 已轉給你）');
    try { N().sfx('coin'); N().toast('委託完成：' + short(c.who) + '　+' + money(c.rw)); } catch (e) { /* 略過 */ }
    bump('req'); VER++; N().save(); N().hud();
    const st = stage(); if (st) { st.refresh(); if (c.k === 'bring') st.emote(c.who, 'glad', 1800); }
  }
  const reqText = c => (c.k === 'bring' ? '帶一份「' + NV().itemName(c.item) + '」給' + short(c.who) : c.k === 'help' ? '去' + DNAME[c.did] + c.vn + '幫忙一班（做任何一件有酬勞的工作）' : '把' + short(c.who) + '託的東西帶給' + DNAME[c.did] + c.vn + '的' + short(c.to));

  /* ---------- 邀約：熟了之後，對方會主動約你 ---------- */
  async function hangout(iv) {
    const nv = NV(), s = S(), l = L(), e = nv.npc(iv.who), hg = index().hang[iv.who] || {}; iv.done = 1;
    const scene = hg.scene || [{ who: iv.who, t: '來得正好。坐，我請你。', ex: 'happy' }, { t: '你們聊了很久，從最近的工作，聊到各自剛來這座城市的那一天。' }, { who: iv.who, t: '跟你聊天很輕鬆。下次再約。', ex: 'smile' }];
    await play({ s: { id: '_hang', n: '和' + short(iv.who) + '的約定', kind: 'bond', who: iv.who, quiet: true }, id: 'h' + l.day, key: '_hang/' + l.day + iv.who, at: {}, scene: scene.concat([{ fr: { [iv.who]: 2 }, fx: { mood: 8 }, pass: 50, mem: { w: iv.who, t: hg.mem || '和' + short(iv.who) + '在' + (e ? e.vn : '老地方') + '見面，' + iv.what + '。' } }]) });
    delete s.b['_hang/' + l.day + iv.who]; delete s.n._hang;
  }
  function newInvite(rnd) {
    const nv = NV(), l = L(), names = (nv.metNames ? nv.metNames() : []).filter(n => nv.frOf(n) >= 6 && nv.npc(n)); if (!names.length) return;
    const who = names[rnd() % names.length], e = nv.npc(who), hg = index().hang[who] || {}, hrs = e.p.hours || [10, 20], a = clamp(Math.max(hrs[0] + 1, 11) + (rnd() % 4), hrs[0], Math.max(hrs[0], Math.min(22, hrs[1] - 2)));
    const what = hg.what || ['一起喝點東西', '坐下來聊聊', '看看對方最近在忙什麼'][rnd() % 3];
    S().inv = { d: l.day, who, hr: [a, Math.min(a + 5, hrs[1] > 24 ? 24 : hrs[1])], what };
    N().msg(short(who), fmt(hg.ask || '今天 {t} 之後我都在' + e.vn + '。有空的話過來，' + what + '？不來也沒關係。').replace(/\{t\}/g, hh(a)));
  }

  /* ---------- 節慶 ---------- */
  const festOn = day => { const c = cal(day); return index().fests.find(st => st.fest.season === c.si && st.fest.dn === c.dn) || null; };
  const festToday = () => festOn(L().day);

  /* ---------- 時間流逝：送到期的訊息、換日 ---------- */
  function tick() {
    if (!N() || !NV()) return; const l = L(), s = S(); index();
    if (RUN) return;
    /* 手機訊息型的段落：條件到了，對方就會傳來 */
    for (const b of IDX.msgs) { if (!avail(b)) continue; s.b[b.key] = l.day; if (!s.n[b.s.id]) s.n[b.s.id] = l.day; for (const m of arr(b.msg)) N().msg(m.f, fmt(m.t)); if (b.do) effects(b.do, b); VER++; }
    if (s.q.length) { const due = s.q.filter(m => m.d < l.day || (m.d === l.day && m.m <= l.min)); if (due.length) { s.q = s.q.filter(m => !due.includes(m)); for (const m of due) N().msg(m.f, m.t); try { N().toast('手機響了：' + due[0].f + '傳來訊息'); } catch (e) { /* 略過 */ } } }
    const iv = s.inv; if (iv && iv.d === l.day && !iv.done && !iv.off && !iv.chk && l.min / 60 >= iv.hr[0] - 1) { iv.chk = 1; if (hashS(iv.who + l.day) % 100 < 12) { iv.off = 1; N().msg(short(iv.who), '抱歉，臨時有事走不開。今天先取消，改天我再約你，好嗎？'); } }
    if (s.day !== l.day) { const prev = s.day; s.day = l.day; if (prev != null) newDay(prev); else wishes(); }
  }
  function newDay(prev) {
    const l = L(), s = S(), nv = NV(), c = cal(l.day); let x = hashS('d' + l.day + (l.district || '')); const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) >>> 8;
    /* 沒赴的約：不扣分，對方只會說一聲 */
    if (s.inv && s.inv.d < l.day) { if (!s.inv.done && !s.inv.off) N().msg(short(s.inv.who), '昨天沒等到你，沒關係，大家都有忙的時候。下次再約。'); s.inv = null; }
    /* 過期的委託 */
    const old = s.req.filter(q => q.due < l.day); if (old.length) { s.req = s.req.filter(q => q.due >= l.day); for (const q of old) N().msg(short(q.who), '上次拜託你的事，我自己處理好了，別放在心上。'); }
    /* 季節與節慶 */
    if (c.dn === 1 && cal(prev).si !== c.si) { N().msg('霓圈官方', '今天起是' + c.sn + '季「' + c.st + '」。' + ['櫻花開了，綠帶公園最好看。', '白天變長了，海堤的晚風很舒服。', '街上的樹開始變色，舊巷的茶特別香。', '天黑得早，霓虹燈也亮得早。'][c.si]); try { N().toast(c.sn + '天到了：' + c.st); } catch (e) { /* 略過 */ } }
    /* 滿一年：只報真的有紀錄的數字 */
    if (c.dn === 1 && c.si === 0 && l.day > 1) N().msg('霓圈官方', '你在新霓市滿 ' + (c.y - 1) + ' 年了。到今天為止：走進過 ' + Object.keys((l.vs && l.vs.v) || {}).length + ' 間場所、認識 ' + nv.met() + ' 個人、' + Object.keys(s.e).filter(k => IDX.byId[k]).length + ' 個故事告一段落、留下 ' + s.mem.length + ' 段共同回憶。完整的回顧在手機「故事」的紀事分頁。');
    const f0 = festOn(l.day), f2 = festOn(l.day + 2);
    /* 節慶每年都有：到了當天，把去年的進度清掉（旗標留著，劇本可以用來寫「去年你也來了」） */
    if (f0) { for (const b of f0.beats) delete s.b[b.key]; delete s.e[f0.id]; s.c['fest_' + f0.id] = (s.c['fest_' + f0.id] || 0); }
    if (f2) N().msg('霓圈官方', '後天是「' + f2.n + '」，地點在' + DNAME[f2.fest.did] + '。' + (f2.fest.tip || ''));
    if (f0) { N().msg('霓圈官方', '今天是「' + f0.n + '」！' + hh(f0.fest.hour[0]) + ' 開始，' + DNAME[f0.fest.did] + '見。'); try { N().toast('今天是「' + f0.n + '」'); } catch (e) { /* 略過 */ } }
    const met = nv.metNames ? nv.metNames() : [];
    for (const n of met) if (birthday(n) && nv.frOf(n) >= 1) N().msg('行事曆', '今天是' + short(n) + '的生日。送一份吃的喝的，對方會記很久。');
    /* 認識的人主動傳訊：一天最多一則 */
    const tx = met.filter(n => index().texts[n] && nv.frOf(n) >= 3);
    if (tx.length && rnd() % 100 < 55) { const n = tx[rnd() % tx.length], T = index().texts[n], pool = (l.weather === 'rain' && T.rain) || (f2 && T.fest) || (f0 && T.fest) || T.any || []; if (pool.length) N().msg(short(n), fmt(pool[rnd() % pool.length])); }
    if (!s.inv && l.day % 2 === 0 && rnd() % 100 < 60) newInvite(rnd);
    if (s.req.length < 2 && (l.day === 2 || rnd() % 100 < 65)) { const q = newReq(rnd); if (q) { s.req.push(q); N().msg(short(q.who), fmt(q.t) + '（委託・酬謝 ' + money(q.rw) + '，' + (q.due - l.day) + ' 天內）'); } }
    wishes(); VER++;
  }

  /* ---------- 季節：樹的顏色、飄落的東西 ---------- */
  function fx(g, x0, w, y0, hgt, now) {
    const l = L(), c = cal(l.day), hr = l.min / 60, night = hr < 5.5 || hr >= 19; if (l.weather === 'rain') return;
    const n = Math.min(44, Math.round(w / 20)), fl = festToday();
    const P = (x, y, ww, hh2, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), ww, hh2); };
    if (c.s === 'spring') for (let i = 0; i < n; i++) { const x = x0 + (i * 97.3 + now * (0.010 + (i % 5) * 0.003)) % w + Math.sin(now / 700 + i) * 5, y = y0 + (i * 53.7 + now * (0.018 + (i % 3) * 0.006)) % hgt; P(x, y, 2, 1, i % 3 ? '#FFC2DC' : '#FF9CC4'); P(x + 1, y + 1, 1, 1, '#FFE4F0'); }
    else if (c.s === 'summer') { if (night) for (let i = 0; i < n / 2; i++) { const x = x0 + (i * 131.7 + Math.sin(now / 1900 + i * 2.1) * 26 + w) % w, y = y0 + hgt * 0.45 + ((i * 71.3) % (hgt * 0.5)) + Math.cos(now / 1500 + i) * 9; if ((Math.floor(now / 420) + i) % 4) { P(x, y, 1, 1, '#F4FFB0'); P(x - 1, y, 3, 1, 'rgba(220,255,140,.35)'); P(x, y - 1, 1, 3, 'rgba(220,255,140,.35)'); } } }
    else if (c.s === 'autumn') for (let i = 0; i < n * 0.7; i++) { const x = x0 + (i * 113.1 + now * (0.016 + (i % 4) * 0.004)) % w, y = y0 + (i * 61.9 + now * (0.026 + (i % 3) * 0.007)) % hgt; P(x, y, 2, 2, ['#F0A040', '#D8642C', '#C89A30'][i % 3]); P(x + (Math.floor(now / 260 + i) % 2 ? 2 : -1), y + 1, 1, 1, '#8A4A20'); }
    else for (let i = 0; i < n * 1.2; i++) { const x = x0 + (i * 89.3 + Math.sin(now / 900 + i) * 7 + now * 0.004 + w) % w, y = y0 + (i * 47.7 + now * (0.014 + (i % 4) * 0.005)) % hgt; P(x, y, i % 4 ? 1 : 2, i % 4 ? 1 : 2, i % 3 ? '#FFFFFF' : '#DCE8FF'); }
    /* 夏季節慶的晚上放煙火 */
    if (fl && fl.fest.fireworks && night) for (let k = 0; k < 3; k++) { const T = 2600 + k * 700, ph = ((now + k * 900) % T) / T, cx = x0 + ((k * 0.31 + 0.2 + Math.floor((now + k * 900) / T) * 0.17) % 1) * w, cy = y0 + 26 + k * 14, col = ['#FF4FA8', '#3FF6FF', '#FFD23F'][(k + Math.floor((now + k * 900) / T)) % 3];
      if (ph < 0.25) P(cx, cy + (1 - ph / 0.25) * 60, 1, 3, '#FFF2C0'); else { const rr = (ph - 0.25) / 0.75 * 30; for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2; if (ph < 0.85 || a % 2) P(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr * 0.9 + rr * rr * 0.012, ph > 0.7 ? 1 : 2, ph > 0.7 ? 1 : 2, col); } } }
  }

  /* ---------- 手機：故事手帳 ---------- */
  const stepOf = st => st.beats.filter(b => S().b[b.key]).length;
  function nextHint(st) {
    const cand = st.beats.filter(ready); if (!cand.length) return { t: '等待事情自己發生。', wait: 1 };
    const b = cand.find(x => !test(x.when)) || cand.find(x => { const w = test(x.when); return w && w[0] !== '~'; }) || cand[0], w = test(b.when), nv = NV();
    let where = ''; if (b.at.vid) { const v = (nv.all()[b.at.did] || []).find(x => x.id === b.at.vid); where = DNAME[b.at.did] + '・' + (v ? v.n : ''); } else if (b.at.npc) { const e = nv.npc(b.at.npc); where = e ? DNAME[e.did] + '・' + e.vn + '（找' + short(b.at.npc) + '）' : ''; } else if (b.at.home) where = '家裡';
    return { t: fmt(b.hint || (b.trig === 'msg' ? '等對方聯絡你。' : '去看看接下來會發生什麼。')), where, why: w ? w.replace(/^~/, '') : '', wait: b.trig === 'msg' || (w && w[0] === '~') };
  }
  let TAB = 'story';
  function journalEl() {
    index(); const s = S(), l = L(), nv = NV(), box = h('div', { class: 'nsj' });
    const ft = festToday(), known = IDX.stories.filter(st => s.n[st.id] || st === ft), act = known.filter(st => !s.e[st.id] && (st.kind !== 'festival' || st === ft)), done = known.filter(st => s.e[st.id]);
    const tabs = [['story', '故事', act.length], ['todo', '委託・心願', s.req.length], ['mem', '回憶', s.mem.length], ['city', '紀事', s.hist.length]];
    const draw = () => {
      box.textContent = '';
      box.append(h('div', { class: 'nsj-top' }, [h('b', { text: cal().sn + '・' + cal().st }), h('span', { text: dayLabel() + '　第 ' + cal().y + ' 年' })]),
        h('div', { class: 'nsj-tabs', role: 'tablist' }, tabs.map(([k, n, c]) => h('button', { role: 'tab', 'aria-selected': String(TAB === k), onclick: () => { TAB = k; draw(); try { N().sfx('click'); } catch (e) { /* 略過 */ } } }, [n, c ? h('i', { text: c }) : null]))));
      if (TAB === 'story') {
        if (!known.length) box.append(h('p', { class: 'nsj-empty', text: '還沒有遇到故事。走進城裡的場所，留意頭上有黃色「！」的人和東西。' }));
        for (const st of act.sort((a, b) => (a.kind === 'main' ? 0 : 1) - (b.kind === 'main' ? 0 : 1))) { const hn = nextHint(st), n = stepOf(st), tot = st.len || st.beats.length;
          box.append(h('div', { class: 'nsj-card ' + st.kind }, [h('div', { class: 'nsj-k' }, [h('i', { text: (KIND[st.kind] || KIND.side)[0] }), st.who ? h('span', { text: short(st.who) }) : null, h('em', { text: Math.min(n, tot) + '/' + tot })]), h('b', { text: st.n }), st.desc ? h('p', { text: fmt(st.desc) }) : null,
            h('div', { class: 'nsj-next' + (hn.wait ? ' wait' : '') }, [h('small', { text: hn.wait ? '等待' : '下一步' }), h('span', { text: hn.t }), hn.where ? h('em', { text: hn.where }) : null, hn.why ? h('em', { class: 'why', text: hn.why }) : null])])); }
        if (done.length) { box.append(h('h4', { text: '已經告一段落' })); for (const st of done) box.append(h('div', { class: 'nsj-card done ' + st.kind }, [h('div', { class: 'nsj-k' }, [h('i', { text: (KIND[st.kind] || KIND.side)[0] }), h('em', { text: dayLabel(s.e[st.id].d) })]), h('b', { text: st.n }), s.e[st.id].t ? h('p', { text: '結局：' + s.e[st.id].t }) : null])); }
        const hid = IDX.stories.filter(st => !s.n[st.id] && st.kind !== 'festival'), tease = hid.filter(st => st.tease && (!st.when || !test(st.when)) && st.beats[0] && ready(st.beats[0])).slice(0, 4);
        if (tease.length) { box.append(h('h4', { text: '城裡的傳聞' })); for (const st of tease) box.append(h('div', { class: 'nsj-card rumor' }, [h('p', { text: fmt(st.tease) })])); }
        if (hid.length) box.append(h('p', { class: 'nsj-note', text: '這座城市還有 ' + hid.length + ' 個故事沒遇到。它們不會消失，也不用急。' }));
      } else if (TAB === 'todo') {
        box.append(h('h4', { text: '別人拜託你的事' }));
        if (!s.req.length) box.append(h('p', { class: 'nsj-empty', text: nv.met() ? '目前沒有委託。認識的人需要幫忙時會傳訊息給你。' : '還沒有認識的人。先去和城裡的人聊聊天。' }));
        for (const c of s.req) box.append(h('div', { class: 'nsj-card request' }, [h('div', { class: 'nsj-k' }, [h('i', { text: '委託' }), h('span', { text: short(c.who) }), h('em', { text: '剩 ' + (c.due - l.day + 1) + ' 天' })]), h('b', { text: reqText(c) }), h('p', { text: '「' + fmt(c.t) + '」' }), h('div', { class: 'nsj-next' }, [h('small', { text: '酬謝' }), h('span', { text: money(c.rw) + '、熟悉度 +2' })])]));
        if (s.inv && s.inv.d === l.day && !s.inv.done) box.append(h('div', { class: 'nsj-card bond' }, [h('div', { class: 'nsj-k' }, [h('i', { text: '約定' }), h('span', { text: short(s.inv.who) })]), h('b', { text: s.inv.off ? '對方臨時取消了' : hh(s.inv.hr[0]) + ' 之後，' + s.inv.what }), h('p', { text: s.inv.off ? '不是你的問題，改天再約。' : '去不去都可以，對方不會生氣。' })]));
        box.append(h('h4', { text: '今天的心願' }), h('div', { class: 'nsj-wish' }, wishes().map(w => h('span', { class: w.ok ? 'ok' : '' }, [h('i', { text: w.ok ? '✓' : '' }), w.t]))), h('p', { class: 'nsj-note', text: '心願是你自己今天想做的小事，做到了心情會好一點；沒做到也不會怎樣。累計完成 ' + (s.c.wish || 0) + ' 個心願、' + (s.c.reqDone || 0) + ' 件委託。' }));
      } else if (TAB === 'mem') {
        if (!s.mem.length) box.append(h('p', { class: 'nsj-empty', text: '還沒有共同回憶。和城裡的人一起經歷過的事，會記在這裡。' }));
        const by = {}; for (const m of s.mem) (by[m.w || ''] || (by[m.w || ''] = [])).push(m);
        for (const w of Object.keys(by)) { const e = w && nv.npc(w), fc = e ? nv.npcFace(e.p) : null; box.append(h('div', { class: 'nsj-mem' }, [h('div', { class: 'nsj-who' }, [fc, h('b', { text: w ? short(w) : '這座城市' }), w && e ? h('small', { text: nv.frName(nv.frOf(w)) }) : null]), h('ul', null, by[w].slice().reverse().map(m => h('li', null, [h('small', { text: dayLabel(m.d) }), h('span', { text: m.t })])))])); }
      } else {
        box.append(h('h4', { text: '因為你而留在城市裡的事' }));
        if (!s.hist.length) box.append(h('p', { class: 'nsj-empty', text: '城市紀事還是空白的。有些選擇會留在這座城市的紀錄裡。' }));
        for (const m of s.hist.slice().reverse()) box.append(h('div', { class: 'nsj-card city' }, [h('div', { class: 'nsj-k' }, [h('i', { text: '紀事' }), h('em', { text: dayLabel(m.d) + '・第 ' + cal(m.d).y + ' 年' })]), h('p', { text: m.t })]));
        box.append(h('h4', { text: '到今天為止' }), reviewEl());
      }
    };
    draw(); return box;
  }
  /* 回顧只用真的有紀錄的數字，不編故事 */
  function reviewEl() {
    const s = S(), l = L(), nv = NV(), vs = l.vs || {}, went = Object.keys(vs.v || {}).length, fr = Object.values(vs.fr || {}), friends = fr.filter(x => x >= 10).length, known = fr.filter(x => x >= 3).length;
    const ends = Object.keys(s.e).filter(k => IDX.byId[k]).length, jobs = Object.values(vs.job || {}).reduce((a, j) => a + (j.n || 0), 0), earn = Object.values(vs.job || {}).reduce((a, j) => a + (j.e || 0), 0);
    const rows = [['在新霓市生活', l.day + ' 天'], ['走進過的場所', went + ' 間'], ['認識的人', nv.met() + ' 位（其中 ' + known + ' 位算認識，' + friends + ' 位是朋友）'], ['告一段落的故事', ends + ' 個'], ['共同回憶', s.mem.length + ' 段'], ['完成的委託與心願', (s.c.reqDone || 0) + ' 件・' + (s.c.wish || 0) + ' 個'], ['打工次數與收入', jobs + ' 次・' + money(earn)]];
    return h('dl', { class: 'nsj-rev' }, [].concat(...rows.map(([a, b]) => [h('dt', { text: a }), h('dd', { text: b })])));
  }
  function calendarEl() {
    index(); const l = L(), c = cal(l.day), nv = NV(), box = h('div', { class: 'nsj nsc' }), first = l.day - c.dn + 1, met = nv.metNames ? nv.metNames() : [];
    box.append(h('div', { class: 'nsj-top' }, [h('b', { text: c.sn + '季・' + c.st }), h('span', { text: '第 ' + c.y + ' 年　' + dayLabel() })]));
    const grid = h('div', { class: 'nsc-grid' }); for (const w of WD) grid.append(h('i', { text: w }));
    for (let i = 1; i <= SLEN; i++) { const day = first + i - 1, f = festOn(day), bd = met.filter(n => index().bdays[n] && index().bdays[n][0] === c.si && index().bdays[n][1] === i);
      grid.append(h('div', { class: 'nsc-d' + (i === c.dn ? ' today' : i < c.dn ? ' past' : '') + (f ? ' fest' : '') + (bd.length ? ' bday' : ''), title: (f ? f.n : '') + (bd.length ? ' ' + bd.map(short).join('、') + '生日' : '') }, [h('b', { text: i }), f ? h('small', { text: f.fest.short || f.n }) : bd.length ? h('small', { text: short(bd[0]) + '生日' }) : null])); }
    box.append(grid, h('h4', { text: '接下來' }));
    const up = []; for (const st of IDX.fests) up.push({ d: nextDay(st.fest.season, st.fest.dn), t: st.n, s: DNAME[st.fest.did] + '・' + hh(st.fest.hour[0]) + ' 開始', k: 'fest' });
    for (const n of met) { const b = index().bdays[n]; if (b) up.push({ d: nextDay(b[0], b[1]), t: short(n) + '的生日', s: '送吃的喝的，熟悉度加倍', k: 'bday' }); }
    for (const q of S().req) up.push({ d: q.due, t: '委託到期：' + short(q.who), s: reqText(q), k: 'req' });
    up.sort((a, b) => a.d - b.d);
    for (const u of up.slice(0, 8)) box.append(h('div', { class: 'nsj-card ' + u.k }, [h('div', { class: 'nsj-k' }, [h('i', { text: u.d === l.day ? '今天' : u.d - l.day + ' 天後' }), h('em', { text: dayLabel(u.d) })]), h('b', { text: u.t }), h('p', { text: u.s })]));
    if (!up.length) box.append(h('p', { class: 'nsj-empty', text: '近期沒有行程。' }));
    box.append(h('p', { class: 'nsj-note', text: '一季 14 天，四季一年。節慶當天到會場就能參加；認識的人的生日會標在這裡。' }));
    return box;
  }
  /* 手機圖示上的小紅點：有還沒處理的委託或正在等你的故事 */
  const badge = () => { try { index(); const s = S(); return s.req.length > 0 || IDX.stories.some(st => s.n[st.id] && !s.e[st.id] && st.kind !== 'festival' && st.beats.some(avail)) || !!(festToday() && !s.e[festToday().id]); } catch (e) { return false; } };

  /* 新市民：第一天從中央車站開始（NeonEntry 在搬進公寓時呼叫） */
  function begin() { const s = S(); s.f.newcomer = 1; s.day = L().day; s.go = ['center', 'station']; wishes(); VER++; }
  /* 舊存檔第一次載入劇情：不重播開場，只提醒一聲 */
  function adopt() { const s = S(), l = L(); if (s.v) return; s.v = 1; if (!l.entered) return; if (s.day == null) { s.day = l.day; if (!s.f.newcomer) { s.f.veteran = 1; N().msg('霓圈官方', '新霓市開始有故事了。走進城裡的場所，留意頭上有黃色「！」的人和東西；手機「故事」會記下你遇到的每一件事。'); } wishes(); } }

  window.NEON_STORY = {
    cal, dayLabel, seasonKey: () => cal().s + (festToday() ? 'F' : ''), treeC: () => SEASONS[cal().si].tree, seasons: SEASONS, fx,
    room, objActs, npcActs, npcSay, marks, venueMark, hereHint, acted, tick, arrive, birthday, festToday,
    journalEl, calendarEl, badge, begin, adopt, busy: () => !!RUN,
    state: S, test, flag: (k, v) => { const f = S().f; if (v !== undefined) { if (v) f[k] = 1; else delete f[k]; VER++; } return f[k]; },
    _index: index, _beats: () => index().beats, _stories: () => index().stories, _play: play, _ready: ready, _avail: avail, _why: why, _newDay: newDay, _person: person, _buyables: buyables, _dlg: DLG
  };
})();
