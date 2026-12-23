import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { addDays, atISO, today } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

// 「打開密碼箱」，或直接問「我的 Netflix 密碼是多少」：芝芝不能代查，只能帶過去。「提醒我改密碼」不是在問密碼
function wantsVault(text) {
  const s = text.replace(/[\s？?。]/g, ''), open = /^(請|幫我|麻煩)?(打開|開啟|開|去|看|進|到)?(我的|起司|芝芝)?(密碼箱|密碼庫|證件夾|證件包)$/.exec(s); if (open) return { args: { where: /證件/.test(open[3] + open[4]) ? 'idcards' : 'vault' }, score: 0.9 };
  if (/^(我的|起司|芝芝)?(密碼箱|密碼庫|證件夾|證件包)(裡面?|裏)?(都|還)?(有|放了?|存了?)(什麼|哪些|幾|多少|沒有)/.test(s)) return { args: { where: /證件/.test(s) ? 'idcards' : 'vault' }, score: 0.9 };
  if (!/密碼/.test(s) || /產生|生成|一組|改|換|設|提醒|記得|待辦|筆記/.test(s)) return null;
  return /密碼(是|為)?(什麼|多少|幾號|哪個|忘)/.test(s) || /^(請|幫我|麻煩)?(查|找|看|告訴我|給我).{0,16}密碼$/.test(s) ? { args: { where: 'vault' }, score: 0.92 } : null;
}
// 給芝芝的工具只有這兩個。產生的密碼直接放進剪貼簿，回給模型的只有「放好了」，不含密碼
const tools = [
  { name: 'open_vault', title: '打開密碼箱', icon: 'vault', perm: 'read', desc: '帶使用者到密碼箱（要自己輸入主密碼）。看不到、也不能代查裡面的任何內容。', params: { type: 'object', properties: { where: { type: 'string', enum: ['vault', 'idcards'], description: '密碼箱或證件夾，預設密碼箱' } } },
    match: wantsVault,
    run: ({ where } = {}) => { const to = where === 'idcards' ? '#/idcards' : '#/vault'; go(to); return { message: where === 'idcards' ? '證件夾打開了，輸入主密碼就能看' : '密碼箱打開了，輸入主密碼就能看', open: to }; } },
  { name: 'generate_password', title: '產生密碼', icon: 'dices', perm: 'read', desc: '產生一組隨機密碼，直接放進使用者的剪貼簿。不會把密碼告訴你。', params: { type: 'object', properties: { length: { type: 'number', description: '幾個字，8 到 48，預設 20' }, words: { type: 'boolean', description: '要好記的英文詞組' } } },
    match: (t) => { if (!/密碼/.test(t) || !/產生|生成|隨機|想一組|做一組|來一組|給我一組/.test(t)) return null; const n = +(/(\d{1,2})\s*(個字|位|字元|碼)/.exec(t)?.[1] || 0); return { args: { ...(n >= 8 && n <= 48 && { length: n }), ...(/好記|詞組|單字/.test(t) && { words: true }) }, score: 0.85 }; },
    async run({ length, words } = {}) {
      const [{ GEN, generate }, { copyOut }, { settings }] = await Promise.all([import('./gen.mjs'), import('./clip.mjs'), import('../../core/settings.mjs')]), o = { ...GEN, ...settings.peek('vault.gen', {}), mode: words ? 'words' : 'chars', ...(length && { length: Math.max(8, Math.min(48, Math.round(length))) }) }, password = generate(o);
      if (document.hasFocus() && (await copyOut(password, '新的密碼', { secret: true, quiet: true }))) return { message: '產生好了，已經放進剪貼簿' };
      const { openGenerator } = await import('./gen-sheet.mjs'); openGenerator({ first: password }); return { message: '產生好了，按「複製」就能貼上' };
    } }
];
const commands = [
  { id: 'vault.new', title: '新增密碼', icon: 'key-round', keywords: '帳號 登入 password', run: () => go('#/vault/new') }, { id: 'vault.gen', title: '產生密碼', icon: 'dices', keywords: '隨機 密碼 password', run: async () => (await import('./gen-sheet.mjs')).openGenerator() },
  { id: 'vault.lock', title: '密碼箱上鎖', icon: 'lock', keywords: '鎖 lock', run: async () => { const safe = await import('./safe.mjs'); safe.lock('', { tell: true }); (await import('../../core/ui.mjs')).toast('鎖好了', { icon: 'lock' }); } }
];
// 到期提醒：提早的那一天、前兩週、當天。通知裡只說有一張證件，不寫是哪一張
export async function dueSoon({ from, to }) {
  const list = await (await import('./safe.mjs')).readDue(), out = [];
  for (const { id, until, lead } of list) for (const n of new Set([lead, Math.min(14, lead), 0])) { const at = Date.parse(atISO(addDays(until, -n), '09:00')); if (at >= from && at <= to) out.push({ key: `vault-due-${id}-${until}-${n}`, at, title: n ? '有一張證件快到期' : '有一張證件今天到期', body: '打開證件夾看看', icon: 'id-card', open: `#/idcards/${id}` }); }
  return out;
}

export default defineModule({
  id: 'vault', name: '密碼箱', en: 'Vault', icon: 'vault', tint: 'cocoa', group: 'tool', order: 11, base: import.meta.url, desc: '密碼與證件，加密鎖在這台裝置', keywords: '密碼 證件 加密 password 信用卡 wifi 兩步驟驗證',
  tools, commands, settings: [{ id: 'vault', title: '密碼箱', icon: 'vault', order: 44, load: () => import('./settings.mjs') }],
  onBoot: () => { addReminders('vault', dueSoon); }
});
