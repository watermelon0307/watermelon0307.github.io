/* chizu
{
  "id": "fx-rate", "name": "匯率", "version": "1.0.0", "author": "芝芝", "icon": "banknote", "chizu": ">=1.0.0",
  "desc": "常用外幣換多少台幣，金額可以自己改。",
  "permissions": [{ "id": "net:open.er-api.com", "why": "每天抓一次匯率，只送出你選的本國貨幣" }],
  "config": [{ "id": "base", "type": "select", "label": "本國貨幣", "default": "TWD", "options": ["TWD", "HKD", "CNY", "MYR", "SGD", "JPY", "USD", "EUR"] }, { "id": "list", "type": "text", "label": "要看哪些外幣", "hint": "用逗號分開，例如 JPY, USD, EUR", "default": "JPY, USD, EUR, KRW" }],
  "widgets": [{ "id": "rates", "name": "匯率", "desc": "常用外幣換算", "sizes": ["s", "m"] }]
}
*/
const NAMES = { TWD: '台幣', USD: '美元', JPY: '日圓', EUR: '歐元', KRW: '韓元', CNY: '人民幣', HKD: '港幣', GBP: '英鎊', AUD: '澳幣', CAD: '加幣', SGD: '新幣', THB: '泰銖', MYR: '馬幣', VND: '越南盾', CHF: '瑞郎', NZD: '紐幣', PHP: '披索', IDR: '印尼盾' }, HALF = 12 * 3600000;
const picks = () => { const b = chizu.config.base || 'TWD'; return [...new Set(String(chizu.config.list || '').toUpperCase().match(/[A-Z]{3}/g) || [])].filter((c) => c !== b).slice(0, 8); };
async function rates(fresh) {
  const base = chizu.config.base || 'TWD', old = await chizu.store.get('rates'); if (!fresh && old?.base === base && Date.now() - old.at < HALF) return old;
  try { const r = await chizu.net.json(`https://open.er-api.com/v6/latest/${base}`); if (r?.result !== 'success' || !r.rates) throw new Error('對方沒有回傳匯率'); const now = { base, at: Date.now(), day: chizu.today(new Date(r.time_last_update_unix * 1000)), rates: r.rates }; await chizu.store.set('rates', now); return now; } catch (e) { if (old?.base === base) return { ...old, late: e.message }; throw e; }
}
const money = (n) => (n >= 1000 ? Math.round(n).toLocaleString('en-US') : n >= 10 ? n.toFixed(1) : n >= 0.1 ? n.toFixed(2) : n.toPrecision(2));
chizu.widget('rates', {
  every: 1800, state: { amount: '100' },
  async start(me) { me.state.amount = String(me.cfg?.amount || '100'); me.state.bad = ''; try { me.state.data = await rates(); } catch (e) { me.state.data = null; me.state.bad = e.message; } },
  view(me) {
    const { data, bad, amount } = me.state, base = chizu.config.base || 'TWD'; if (!data) return chizu.app.preview ? ui.col([ui.input('amount', { value: '100', label: '外幣金額', type: 'number' }), ui.list(picks().map((c) => ui.item(NAMES[c] || c, { lead: c, meta: `… ${base}` }))), ui.text('安裝後才會抓匯率', { size: 's', dim: true })]) : ui.col([ui.empty('還沒有匯率', bad, { icon: 'cloud-off' }), ui.button('再抓一次', 'again', { icon: 'refresh-cw', block: true })]);
    const n = Math.abs(parseFloat(amount)) || 0, list = picks().filter((c) => data.rates[c]).slice(0, me.size === 's' ? 3 : 8); if (!list.length) return ui.empty('還沒有選外幣', '到這個外掛的設定填，例如 JPY, USD');
    return ui.col([ui.input('amount', { value: amount, label: '外幣金額', type: 'number' }), ui.list(list.map((c) => ui.item(NAMES[c] || c, { lead: c, meta: `${money((n * (data.rates[base] || 1)) / data.rates[c])} ${NAMES[base] || base}` }))), ui.row([ui.text(data.late ? `這是 ${data.day} 的，剛才沒抓到新的` : `${data.day} 更新`, { size: 's', dim: true }), ui.space(), ui.link('Rates By Exchange Rate API', 'https://www.exchangerate-api.com')], { wrap: true })]);
  },
  tick: async (me) => { try { me.state.data = await rates(); } catch { /* 沒有網路就用上次的 */ } },
  on: { amount: (me, v) => { me.state.amount = v; return me.setCfg({ amount: v }); }, again: async (me) => { me.state.data = await rates(true); } }
});
