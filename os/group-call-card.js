/* 群聊裡的群通話（Group.html）：通話紀錄卡、逐字稿、還沒掛斷的提示。
   資料都在群聊訊息裡：每一句是 meta.gcall＝哪一通，掛斷後的系統訊息是 meta.groupCall＝{ id, seconds, video, lines, members }。
   通話畫面是 os/GroupCall.html；還開著的那一通記在 localStorage 的 warmth.gcall.open。 */
(function () {
  'use strict';
  const W = window.WOS, OPEN = 'warmth.gcall.open';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (k, zh) => window.WarmthI18n?.t('gcall.' + k, zh) || zh;
  const PHONE = 'M7.2 4.2h2.6l1.5 4-2 1.5a10.5 10.5 0 0 0 5 5l1.5-2 4 1.5v2.6a2 2 0 0 1-2.2 2A15.6 15.6 0 0 1 5.2 6.4a2 2 0 0 1 2-2.2z', CAM = 'M4 7.5h10.5v9H4zM14.5 11l5-3v8l-5-3';
  const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const read = () => { try { return JSON.parse(localStorage.getItem(OPEN) || 'null'); } catch { return null; } };
  const owner=W?.draftOwner?.();
  const current=()=>W?.isCurrentProfile?.()!==false && W?.draftOwner?.()===owner;
  function drop(o) {
    const target=read();
    if (!current() || o.id!==target?.id || o.conv!==target.conv) return;
    try { localStorage.removeItem(OPEN); } catch { /* 下次再清 */ }
  }
  const len = s => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ' 小時 ' : '') + (m ? m + ' 分 ' : '') + (h ? '' : s % 60 + ' 秒'); };
  const url = (conv, id) => `/api/conversations/${encodeURIComponent(conv)}/group-call/${id}`;

  function open(conv) {
    try { sessionStorage.setItem('warmth.gcall.conv', conv); } catch { return window.GR?.toast?.('打不開群通話：這個瀏覽器不能暫存資料'); }
    W.go('GroupCall.html');
  }
  const button = () => `<button type="button" class="g-ic" data-gcall="open" aria-label="${esc(T('entry', '群通話'))}">${ico(PHONE)}</button>`;
  function card(m, conv, name) {
    const c = m.meta.groupCall, n = Number(c.lines) || 0;
    return `<div class="g-call"><button type="button" data-gcall="lines" data-id="${esc(c.id)}" data-conv="${esc(conv)}"${n ? '' : ' disabled'}>
      <span class="ic">${ico(c.video ? CAM : PHONE)}</span><span class="t"><b>${esc(T(c.video ? 'video' : 'voice', c.video ? '群視訊通話' : '群語音通話'))}</b><small>${esc(len(c.seconds))}${n ? ` · ${n} 句` : ' · 沒有人說話'}</small></span>${n ? `<em>${esc(T('lines', '逐字稿'))}</em>` : ''}</button></div>`;
  }
  /** 這個群有一通還沒掛斷：回去接著說，或在這裡結束 */
  function strip(conv) {
    const o = read();
    if (!o || o.conv !== conv) return '';
    return `<div class="g-callbar" data-call="${esc(o.id)}">${ico(o.video ? CAM : PHONE)}<span><b>${o.ending ? '通話紀錄待儲存' : esc(T('paused', '通話暫停中'))}</b>${esc(len(o.seconds))}</span>${o.ending ? '' : '<button type="button" data-gcall="open">回到通話</button>'}<button type="button" class="bad" data-gcall="end">${o.ending ? '儲存紀錄' : esc(T('hang', '掛斷'))}</button></div>`;
  }
  async function end(o) {
    await W.api(url(o.conv, 'end'), { method: 'POST', body: { id: o.id, seconds: o.seconds || 1, video: !!o.video } });
    drop(o);
  }
  async function lines(conv,id) {
    const R=window.GR;
    if (!R || !current() || R.S?.conv?.id!==conv) return;
    const request=new AbortController();
    const loading=R.sheet(R.sheetHead(T('lines','逐字稿'),'正在讀取…')+
      '<div class="g-sbody" role="status"></div>','逐字稿',()=>{}).querySelector('.g-sbody');
    R.onSheetDismiss?.(()=>request.abort());
    const active=()=>current() && loading?.isConnected && !request.signal.aborted &&
      R.S.view==='room' && R.S.conv?.id===conv;
    let data;
    try { data=await W.api(url(conv,encodeURIComponent(id)),{signal:request.signal}); }
    catch(e) {
      if (!active()) return;
      R.closeSheet();
      return R.toast('讀不到逐字稿：'+(e?.message || '連線失敗'));
    }
    if (!active()) return;
    const list = data.lines || [], text = list.map(l => (l.sender === 'user' ? '你' : R.nameOf(l.sender)) + '：' + l.text).join('\n');
    R.sheet(R.sheetHead(T('lines', '逐字稿'), list.length + ' 句 · TA 們的台詞由 AI 生成') + `<div class="g-sbody">${list.length ? `<ol class="g-calls">${list.map(l => `<li${l.sender === 'user' ? ' class="me"' : ''}><b>${esc(l.sender === 'user' ? '你' : R.nameOf(l.sender))}<time>${esc(R.hm(l.at))}</time></b><p>${esc(l.text)}</p>${l.sub ? `<small>${esc(l.sub)}</small>` : ''}</li>`).join('')}</ol><p class="g-note">在群聊裡刪掉或收回的句子，這裡也不會出現。</p><button type="button" class="g-btn g-wide" data-sx="copy">複製全文</button>` : '<p class="g-empty">這通電話的訊息都已經刪除。</p>'}</div>`,
      '逐字稿', k => { if (k==='copy' && current() && R.S.conv?.id===conv) R.copy(text); });
    // The transcript is private. Clear its DOM when covered or dismissed.
    R.onSheetDismiss?.(()=>{});
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-gcall]'); if (!b || b.disabled || !current()) return;
    e.preventDefault(); const k = b.dataset.gcall, id = window.GR?.S?.conv?.id;
    if (k === 'open' && id) return open(id);
    if (k === 'lines') return lines(b.dataset.conv, b.dataset.id);
    if (k==='end') {
      const o=read(), banner=b.closest('.g-callbar');
      if (!o || o.conv!==id || o.id!==banner?.dataset.call) {
        banner?.remove();
        return;
      }
      b.disabled=true;
      end(o).then(()=>banner.remove(),x=>{
        if (!current() || !b.isConnected || window.GR?.S?.conv?.id!==id) return;
        b.disabled=false;
        window.GR.toast('還沒掛斷：'+(x?.message || '連線失敗'));
      });
    }
  });
  // 放著半天沒回來的那一通：不用再問，直接補上掛斷卡
  const old = read(); if (old && W && current() && Date.now() - old.at > 432e5) end(old).catch(() => {});
  window.YWGroupCall = { button, card, strip, open };
})();
