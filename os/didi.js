// DiDi's personal MCP Key stays in the device vault. Location choices live only in this sheet.
'use strict';
window.WarmthDidi = function ({
  M,
  esc,
  live,
  openSheet,
  sheetOpen,
  openServer,
  testServer,
  exec,
  paint,
  toast,
}) {
  const profile = M.didi;
  const title = '<small class="cn-k">滴滴出行 · 中國大陸</small>';
  const find = () => M.servers().find(profile.is);
  const panel = () => {
    const s = find();
    const action = live(s) ? '查詢出行' : !s ? '連接滴滴' : !s.on ? '已停用 · 管理' : '重新連接';
    return (
      '<div class="cn-reader"><div><b>滴滴出行</b><p>用個人 Key 查地點、路線和預估車資，不會叫車。</p></div>' +
      '<button type="button" class="cn-mini go" data-a="didi" data-id="didi">' +
      action +
      '</button></div>'
    );
  };
  const manage =
    '<div class="cn-acts"><button type="button" class="cn-mini" data-a="go" data-p="mcp">管理連線</button>' +
    '<button type="button" class="cn-mini" data-a="go" data-p="perm">工具權限</button></div>';
  const footer = '<p role="status" aria-live="polite" class="cn-err"></p></form>';
  function show(content, label, work) {
    const ctrl = new AbortController();
    openSheet(title + '<h3 class="cn-sh3">' + label + '</h3>' + content, label, null, () => ctrl.abort());
    const form = document.getElementById('cn-didi');
    if (!form) return;
    const status = form.querySelector('[role=status]');
    const submit = form.querySelector('[type=submit]');
    const active = () => form.isConnected && sheetOpen() && !ctrl.signal.aborted;
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (submit.disabled || !active()) return;
      const original = submit.textContent,
        values = new FormData(form);
      const fields = Array.from(form.elements);
      fields.forEach((el) => (el.disabled = true));
      status.textContent = '';
      submit.textContent = '查詢中…';
      submit.setAttribute('aria-busy', 'true');
      try {
        await work(values, ctrl.signal, active);
      } catch (e) {
        if (active()) status.textContent = e.message || '滴滴服務暫時無法使用';
      } finally {
        fields.forEach((el) => (el.disabled = false));
        submit.textContent = original;
        submit.removeAttribute('aria-busy');
      }
    };
    return form;
  }
  function bind(old) {
    if (old?.locked) return toast('請在原帳號和裝置上解鎖');
    const content =
      '<p class="cn-p">在滴滴官方控制台取得自己的 MCP Key。只需綁定一次，不要把 Key 傳到聊天中。</p>' +
      '<a class="cn-link" target="_blank" rel="noopener noreferrer" href="https://mcp.didichuxing.com/?PR_MARK_KEY=SHOW_CONTROL">前往滴滴官方控制台 ↗</a>' +
      '<form class="cn-form" id="cn-didi" autocomplete="off"><label>個人 MCP Key<input name="key" type="password" required maxlength="512" autocomplete="new-password" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="只貼上 Key"></label>' +
      '<p class="cn-note">餘溫會加密儲存在這台裝置，連線時經餘溫後端轉送給滴滴。僅開放查詢，地點與座標會先請你確認。</p>' +
      '<button class="cn-btn wide" type="submit">' +
      (old ? '驗證並更新' : '驗證並連接') +
      '</button>' +
      footer;
    const form = show(content, '連接滴滴出行', async (data, signal, active) => {
      const key = data.get('key').trim();
      form.elements.key.value = '';
      const s = {
        id: old?.id,
        at: old?.at,
        vaultRef: old?.vaultRef,
        marketId: 'didi-query',
        authType: 'didi-query',
        name: '滴滴出行 · 查詢',
        dom: 'travel',
        transport: 'http',
        via: 'relay',
        protocol: 'legacy',
        ms: 25,
        url: profile.endpoint,
        auth: key,
        on: old ? old.on : true,
        desc: '僅開放個人 Key 授權的地圖及估價查詢。每次送出位置前需確認。',
      };
      const result = await testServer(s, { signal });
      if (!active()) return;
      if (!result.ok || !result.tools?.length) throw Error(result.err || '沒有取得可用的查詢工具');
      const current = old ? M.server(old.id) : find();
      if (
        M.stopped() ||
        current?.id !== old?.id ||
        current?.connectionId !== old?.connectionId ||
        current?.on !== old?.on ||
        current?.vaultRef !== old?.vaultRef
      )
        throw Error('帳號或服務已變更，請重新開啟');
      await M.saveSecure(s);
      M.log({ kind: 'server', sid: s.id, ok: true, note: '已驗證滴滴出行查詢工具' });
      paint(true);
      if (active()) begin(s.id);
    });
  }
  function parse(result) {
    if (!result.ok) throw Error('滴滴未完成查詢，請檢查地點與 Key 的權限');
    if (result.structured != null) return result.structured;
    try {
      return JSON.parse(result.text);
    } catch {
      return result.text;
    }
  }
  function coord(n, max) {
    return (
      (typeof n === 'number' || typeof n === 'string') &&
      /^-?\d+(\.\d+)?$/.test(String(n)) &&
      Number.isFinite(+n) &&
      Math.abs(+n) <= max
    );
  }
  function places(result) {
    const rows = parse(result);
    if (!Array.isArray(rows)) throw Error('滴滴沒有提供可選的地點清單');
    return rows
      .filter(
        (x) =>
          x &&
          typeof x.display_name === 'string' &&
          x.display_name.trim() &&
          coord(x.location?.lng, 180) &&
          coord(x.location?.lat, 90),
      )
      .slice(0, 20)
      .map((x) => ({
        name: x.display_name.slice(0, 120),
        address: String(x.address || x.address_all || x.city || '').slice(0, 200),
        lng: String(x.location.lng),
        lat: String(x.location.lat),
      }));
  }
  function service(id) {
    const s = id ? M.server(id) : find();
    return profile.is(s) ? s : null;
  }
  function begin(id, change) {
    const s = service(id);
    if (M.stopped()) return toast('帳號已切換或裝置 MCP 已停用');
    if (change) return bind(s);
    if (s && !s.on)
      return show('<p class="cn-note">此連線已停用，可在「管理連線」重新開啟。</p>' + manage, '滴滴已停用');
    if (!live(s)) return bind(s);
    const has = (name) => s.tools.some((t) => t.name === name);
    if (!has('maps_textsearch')) return openServer(s.id);
    const modes = Object.keys(profile.queries).filter(
      (x) => has(x) && (/^maps_direction_/.test(x) || /_estimate$/.test(x)),
    );
    if (has('taxi_estimate')) {
      const ix = modes.indexOf('wyc_estimate');
      if (ix !== -1) modes.splice(ix, 1);
    }
    // A form belongs to this one verified connection, including across the two lookup stages.
    async function query(name, args, signal) {
      const cur = service(s.id);
      if (!live(cur) || cur.connectionId !== s.connectionId || M.stopped())
        throw Error('連線已變更，請重新選擇');
      return exec(s.id, name, args, {
        who: '你',
        manual: true,
        confirmed: true,
        signal,
        cancelled: () => signal.aborted,
      });
    }
    const other =
      '<div class="cn-acts"><button type="button" class="cn-mini" data-a="srv" data-sid="' +
      esc(s.id) +
      '">全部查詢工具</button>' +
      '<button type="button" class="cn-mini" data-a="didi-key" data-sid="' +
      esc(s.id) +
      '">更換 Key</button></div>';
    function search(previous) {
      const canPlan = modes.length > 0;
      const content =
        '<form id="cn-didi" class="cn-form" autocomplete="off">' +
        '<label>城市<input required name="city" maxlength="40" placeholder="例如 北京市"></label>' +
        '<label>' +
        (canPlan ? '起點或想查的地點' : '想查的地點') +
        '<input required name="start" maxlength="100" placeholder="輸入地名"></label>' +
        (canPlan
          ? '<label>終點（選填）<input name="end" maxlength="100" placeholder="填入終點可查路線或車資"></label>'
          : '') +
        '<p class="cn-note">只將上方城市和地名經餘溫送至滴滴，不會自動定位。</p>' +
        '<button type="submit" class="cn-btn wide">同意並查詢地點</button>' +
        footer +
        other;
      const form = show(content, '地點與路線', async (data, signal, active) => {
        const city = data.get('city').trim(),
          start = data.get('start').trim(),
          end = data.get('end')?.trim();
        if (!city || !start) throw Error('請填寫城市和地點');
        const lookup = async (keywords) => places(await query('maps_textsearch', { city, keywords }, signal));
        const from = await lookup(start);
        if (!active()) return;
        if (!from.length) throw Error('找不到這個地點，請補充區域或街道');
        if (!end)
          return show(
            '<div class="cn-reading">' +
              from
                .map(
                  (x) =>
                    '<div class="cn-item"><div><b>' +
                    esc(x.name) +
                    '</b><p>' +
                    esc(x.address) +
                    '</p><p>' +
                    esc(x.lng + ', ' + x.lat) +
                    '</p></div></div>',
                )
                .join('') +
              '</div><button type="button" class="cn-btn wide" data-a="didi">重新查詢</button>',
            '搜尋結果',
          );
        const to = await lookup(end);
        if (!active()) return;
        if (!to.length) throw Error('找不到終點，請補充區域或街道');
        choose({ city, start, end }, from, to);
      });
      if (previous) for (const k of ['city', 'start', 'end']) form.elements[k].value = previous[k];
    }
    function choose(prev, from, to) {
      const select = (key, label, rows) =>
        '<label>' +
        label +
        '<select name="' +
        key +
        '" required><option value="">請選擇</option>' +
        rows
          .map((x, i) => '<option value="' + i + '">' + esc(x.name + ' · ' + x.address) + '</option>')
          .join('') +
        '</select><small data-detail="' +
        key +
        '"></small></label>';
      const content =
        '<form id="cn-didi" class="cn-form">' +
        select('from', '起點', from) +
        select('to', '終點', to) +
        '<label>查詢項目<select name="mode">' +
        modes.map((k) => '<option value="' + k + '">' + esc(profile.queries[k]) + '</option>').join('') +
        '</select></label><p class="cn-note">確認後將所選地點及座標送至滴滴，只查詢本次資料，不會下單。</p>' +
        '<div class="cn-acts"><button class="cn-btn ghost" type="button" id="didi-back">修改地點</button>' +
        '<button class="cn-btn" type="submit">確認並查詢</button></div>' +
        footer;
      const form = show(content, '核對起終點', async (data, signal, active) => {
        const a = from[data.get('from')],
          b = to[data.get('to')],
          mode = data.get('mode');
        if (!a || !b || !modes.includes(mode)) throw Error('請選擇起終點與查詢項目');
        const origin = a.lng + ',' + a.lat,
          destination = b.lng + ',' + b.lat;
        if (origin === destination) throw Error('起點和終點相同，請重新選擇');
        const estimate = /_estimate$/.test(mode);
        const args = estimate
          ? {
              from_name: a.name,
              from_lng: a.lng,
              from_lat: a.lat,
              to_name: b.name,
              to_lng: b.lng,
              to_lat: b.lat,
            }
          : { origin, destination, ...(mode === 'maps_direction_transit' ? { city: prev.city } : {}) };
        const result = await query(mode, args, signal);
        if (!active()) return;
        const value = parse(result);
        let html = '';
        if (estimate && Array.isArray(value?.items)) {
          const fares = value.items.filter((x) => x && x.productName && x.priceText != null);
          if (!fares.length) throw Error('滴滴目前沒有提供這段行程的車資');
          html =
            '<div class="cn-reading">' +
            fares
              .map(
                (x) =>
                  '<div class="cn-item"><div><b>' +
                  esc(x.productName) +
                  '</b></div><b>' +
                  esc(x.priceText) +
                  '</b></div>',
              )
              .join('') +
            '</div>';
        } else {
          const text = estimate
            ? result.text
            : typeof value === 'string'
              ? value
              : JSON.stringify(value, null, 2);
          if (!text) throw Error('滴滴沒有傳回可顯示的結果');
          html =
            '<pre class="cn-output">' +
            esc(text.slice(0, 40000)) +
            (text.length > 40000 ? '…（已截短）' : '') +
            '</pre>';
        }
        show(
          '<p class="cn-p">' +
            esc(a.name + ' → ' + b.name) +
            '</p>' +
            html +
            (estimate ? '<p class="cn-note">僅供參考，以滴滴當下顯示的車資為準。</p>' : '') +
            '<button class="cn-btn wide" type="button" data-a="didi">重新查詢</button>',
          profile.queries[mode],
        );
      });
      form.querySelector('#didi-back').onclick = () => search(prev);
      for (const [key, rows] of [
        ['from', from],
        ['to', to],
      ]) {
        form.elements[key].onchange = (e) => {
          const item = rows[e.target.value];
          form.querySelector('[data-detail="' + key + '"]').textContent = item
            ? item.name + ' · ' + item.address + ' · ' + item.lng + ',' + item.lat
            : '';
        };
      }
    }
    search();
  }
  return { panel, begin };
};
