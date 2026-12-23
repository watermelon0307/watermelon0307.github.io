// 物件種類「應用」。module.mjs 開機時就會載入這個檔，所以只放種類的定義，不碰執行環境。
export const APP_KIND = {
  kind: 'app', name: '應用', icon: 'app-window', color: 'cheese',
  route: (o) => '#/genesis/app/' + o.id,
  text: (o) => [o.title, o.desc, ...(o.spec?.pages || []).map((p) => p.title)].filter((t) => t && !String(t).includes('{{')).join('\n'),
  sub: (o) => o.desc || '',
  defaults: { desc: '', spec: null, tables: {}, flows: {}, granted: [], by: 'user', from: null, openedAt: null }
};
