/* 同一份 TycoonEngine 對局的可捲動棋盤。格子順序固定，旋轉時只調整格子的位置。 */
(function () {
  'use strict';
  const E = window.TycoonEngine, D = window.TycoonData;
  const swatch = c => /^#[\da-f]{6}$/i.test(c) ? c : '#d2b47a';
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const node = (parent, tag, cls, value) => {
    const el = document.createElement(tag);
    el.className = 'ty-m-' + cls;
    if (value != null) el.textContent = value;
    parent.appendChild(el);
    return el;
  };
  function create(root, { ico, kfmt, reduce }) {
    const map = node(root, 'section', 'board');
    map.setAttribute('aria-label', '平面棋盤');
    const badge = node(map, 'div', 'badge');
    const location = node(badge, 'b', 'where'), roll = node(badge, 'span', 'roll');
    const scroll = node(map, 'div', 'scroll');
    scroll.setAttribute('aria-label', '沿箭頭前進，點地塊查看詳情');
    scroll.setAttribute('role', 'region');
    const grid = node(scroll, 'div', 'grid');
    const footer = node(scroll, 'div', 'end');
    footer.textContent = '繞行一圈 · 回到起點';
    const cells = [];
    let state, world, cols = 0, camera = -1, playing = true, selected = -1, version = 0;
    function focus(i, force) {
      const cell = cells[i];
      if (!cell || !scroll.clientHeight) return;
      camera = i;
      const y = cell.el.offsetTop, h = scroll.clientHeight;
      if (!force && y >= scroll.scrollTop + 4 && y + cell.el.offsetHeight <= scroll.scrollTop + h - 4) return;
      scroll.scrollTop = Math.max(0, y - Math.max(0, (h - cell.el.offsetHeight) * .34));
    }
    function layout() {
      if (!scroll.clientWidth) return;
      const n = Math.max(2, Math.min(9, Math.floor((scroll.clientWidth - 10) / 88)));
      if (cols !== n) {
        cols = n;
        grid.style.setProperty('--cols', n);
        cells.forEach(({el, arrow}, i) => {
          const row = Math.floor(i / n), x = i % n;
          el.style.gridColumn = row % 2 ? n - x : x + 1;
          el.style.gridRow = row + 1;
          arrow.textContent = i + 1 === cells.length ? '↺' : x === n - 1 ? '↓' : row % 2 ? '←' : '→';
        });
      }
      focus(selected >= 0 ? selected : camera, true);
    }
    const ro = new ResizeObserver(layout);
    ro.observe(scroll);
    function load(wk) {
      version++;
      world = D.byKey[wk]; api.world = wk;
      cells.length = cols = 0;
      camera = selected = -1;
      grid.replaceChildren(); roll.textContent = '';
      for (const t of world.board) {
        const district = world.districts[t.d], type = D.TYPE[t.t] || {};
        const el = node(grid, 'button', 'tile');
        el.type = 'button';
        el.dataset.tile = t.i;
        el.dataset.kind = t.t;
        el.style.setProperty('--area', swatch(district?.color));
        const line = node(el, 'span', 'line');
        node(line, 'small', 'id', String(t.i).padStart(2, '0'));
        const arrow = node(line, 'span', 'arrow');
        const marks = node(line, 'span', 'pawns');
        node(el, 'b', 'name', t.name);
        const detail = node(el, 'span', 'detail');
        const icon = node(detail, 'span', 'icon');
        icon.innerHTML = ico((t.t === 'land' ? district?.icon : type.icon) || 'g-xplore');
        const label = node(detail, 'span', 'label');
        cells.push({ el, marks, arrow, label, t, desc: '' });
      }
      scroll.scrollTop = 0;
      layout();
    }
    scroll.addEventListener('click', e => {
      const b = e.target.closest('button[data-tile]');
      if (b && state && playing) api.onTile?.(+b.dataset.tile);
    });
    function pawns(i, moving, actor) {
      const c = cells[i]; if (!c) return;
      const here = state.players.filter(p => !p.out && p.w === api.world && (moving && p.id === moving.pid ? moving.i : p.pos) === i);
      c.el.classList.toggle('current', here.some(p => p.id === actor));
      c.el.classList.toggle('occupied', !!here.length);
      c.marks.replaceChildren();
      here.sort((a,b) => Number(a.id !== actor) - Number(b.id !== actor));
      here.slice(0,3).forEach(p => {
        const pawn = node(c.marks, 'span', 'pawn', Array.from(p.name || '？')[0]);
        pawn.style.setProperty('--pawn', swatch(p.color));
      });
      if (here.length > 3) node(c.marks, 'span', 'more', '+' + (here.length - 3));
      c.el.setAttribute('aria-label', c.desc + (here.length ? '，棋子 ' + here.map(p => p.name).join('、') : ''));
    }
    function locate(pid, i, force) {
      const t = world.board[i], p = state?.players[pid]; if (!t || !p) return;
      location.textContent = p.name + ' · ' + i + ' ' + t.name;
      focus(i, force);
    }
    function sync(S) {
      state = S;
      const board = S.B[api.world], actor = E.actor(S);
      cells.forEach((c, i) => {
        const owner = S.players[board.own[i]], t = c.t;
        const info = t.t !== 'land' ? (D.TYPE[t.t]?.name === t.name ? '' : D.TYPE[t.t]?.name || '')
          : owner ? owner.name + (board.mort[i] ? ' · 抵押' : ' · Lv.' + board.lv[i]) : '$' + kfmt(t.price);
        if (c.label.textContent !== info) c.label.textContent = info;
        c.el.classList.toggle('owned', !!owner);
        if (owner) c.el.style.setProperty('--owner', swatch(owner.color));
        c.desc = '第 ' + i + ' 格，' + t.name + (info ? '，' + info : '');
        pawns(i, null, actor);
      });
      const p = S.players[actor];
      if (p?.w === api.world) locate(actor, p.pos, true);
    }
    async function play(events, S, opt) {
      const token = ++version;
      state = S;
      const instant = () => reduce || document.hidden || opt?.skip || !playing;
      for (const e of events) {
        if (token !== version) return;
        api.onEvent?.(e);
        if (e.t === 'dice') {
          roll.textContent = e.d[0] + ' + ' + e.d[1] + ' ＝ ' + (e.d[0] + e.d[1]) + ' 步';
          if (!instant()) { api.onSound?.('dice', .55); await delay(250 / api.speed); }
        }
        if (e.t === 'move' && e.w === api.world && !instant()) {
          let prev = e.from;
          const n = Math.min(Math.abs(e.steps) || 1, 12);
          for (let k = 1; k <= n; k++) {
            if (token !== version) return;
            if (instant()) break;
            const i = k === n ? e.to : (e.from + Math.round(k * e.steps / n) + world.n) % world.n;
            const moving = { pid:e.pid, i };
            pawns(prev, moving, e.pid); pawns(i, moving, e.pid);
            locate(e.pid, i, false); api.onSound?.('step');
            prev = i;
            await delay(100 / api.speed);
          }
        }
        if (!instant() && ['event','card','hidden'].includes(e.t)) await delay(1000 / api.speed);
      }
      if (token === version) sync(S);
    }
    function highlight(key, tiles) {
      grid.querySelectorAll('.' + key).forEach(el => el.classList.remove(key));
      for (const i of tiles || []) cells[i]?.el.classList.add(key);
    }
    const api = {
      flat:true, speed:1, world:null, load, sync, play,
      stage: { stop() { playing = false; }, start() { playing = true; } },
      setPlayers() {}, // 棋子與姓名直接從狀態讀取
      setSurface(v) { api.surface = v; map.dataset.surface = v || ''; },
      setInsets(top, bottom, left, right) {
        map.style.inset = [top, right, bottom, left].map(n => Math.max(0, Math.round(n)) + 'px').join(' ');
      },
      setView() {
        const pid = state ? E.actor(state) : -1, p = state?.players[pid];
        if (p?.w === api.world) locate(pid, p.pos, true);
      },
      select(i) {
        selected = i;
        highlight('picked', [i]);
        if (i >= 0) focus(i, true);
      },
      hint(tiles) { highlight('eligible', tiles); if (tiles?.length) focus(tiles[0], true); },
      preview(pid) {
        const p = pid == null ? null : state?.players[pid];
        highlight('reach', p?.w === api.world ? Array.from({length:11}, (_,i) => (p.pos + 2 + i) % world.n) : []);
      },
      jump(i) { focus(i, true); cells[i]?.el.focus({preventScroll:true}); },
      emote(pid, value) {
        const p = state?.players[pid];
        if (p?.w !== api.world || !cells[p.pos]) return;
        const em = node(cells[p.pos].el, 'span', 'emoji', value);
        setTimeout(() => em.remove(), 1400);
      },
      dispose() { version++; ro.disconnect(); map.remove(); }
    };
    return api;
  }
  window.TycoonMap = { create };
})();
