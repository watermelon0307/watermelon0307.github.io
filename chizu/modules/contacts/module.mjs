import { defineModule, kindInfo } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const val = (x) => (typeof x === 'string' ? x : x?.value || '');
export default defineModule({
  id: 'contacts', name: '名片夾', en: 'Contacts', icon: 'address-book', tint: 'sea', group: 'small', order: 12, base: import.meta.url, desc: '聯絡人、生日與往來紀錄', keywords: '聯絡人 名片 人 電話 通訊錄 生日 送禮 vcard QR',
  kinds: [{ ...kindInfo('person'), sub: (o) => [o.role, o.company].filter(Boolean).join('・'), text: (o) => [o.title, o.nick, o.company, o.role, o.note, o.met, o.likes, o.next, ...(o.phones || []).map(val), ...(o.emails || []).map(val), ...(o.addresses || []).map(val), ...(o.socials || []).map(val), ...(o.gifts || []).map((g) => g.what), ...(o.log || []).map((l) => l.note)].filter(Boolean).join('\n') }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'contacts.new', title: '新增聯絡人', icon: 'user-plus', keywords: '名片 人 電話', run: async () => { go('#/contacts'); (await import('./form.mjs')).openPerson(); } }, { id: 'contacts.scan', title: '拍名片', icon: 'camera', keywords: '掃描 名片 相機', run: async () => { go('#/contacts'); (await import('./scan.mjs')).openScan(); } }, { id: 'contacts.me', title: '我的名片', icon: 'qr-code', keywords: 'QR 電子名片 自我介紹', run: () => go('#/contacts/me') }],
  widgets: [{ id: 'contacts.near', title: '想聯絡的人', desc: '快到的生日和好久沒聯絡的人', icon: 'address-book', sizes: ['s', 'm'], load: () => import('./widget.mjs') }],
  settings: [{ id: 'contacts', title: '名片夾', icon: 'address-book', order: 44, load: () => import('./settings.mjs') }],
  onBoot() { addReminders('contacts', async (range) => (await import('./data.mjs')).birthdayReminders(range)); }
});
