import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { B, L, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
const ids = L('照片 id', { type: 'string' });

export default defineModule({
  id: 'album', name: '相冊', en: 'Album', icon: 'image-square', tint: 'sea', group: 'small', order: 4, base: import.meta.url, desc: '照片分類與管理', keywords: '照片 圖片 相簿 拼貼 幻燈片 濾鏡 修圖 相似 重複',
  // 照片本身是 media（檔案櫃也看得到同一張），多記 takenAt、w、h、spot{lat,lng,name}、people[{id,name,x,y}]、pal[顏色]、edit（修圖的配方）、edited{blobId,w,h}。
  // 相簿只存照片的 id：同一張可以放進好幾本，刪掉相簿照片還在。
  kinds: [{ kind: 'photoalbum', name: '相簿', icon: 'album', color: 'sea', route: (o) => '#/album/a/' + o.id, text: (o) => [o.title, o.note].filter(Boolean).join('\n'), sub: (o) => `${(o.items || []).length} 張`, defaults: { items: [], cover: null, note: '' } }],
  tools: [
    T('add_photos', '放照片進相冊', 'create', 'image-plus', '把已經在芝芝裡的圖片（ids，附件也可以）放進相冊，並補上相簿、人物、地點、標籤、說明。沒有給 ids 時會打開選照片的畫面讓使用者自己挑。', P({ ids, album: S('放進哪一本相簿，沒有就新建'), people: L('照片裡有誰', { type: 'string' }), place: S('在哪裡拍的'), tags: L('標籤', { type: 'string' }), note: S('一句說明'), date: S('拍攝日期 YYYY-MM-DD') }), { keywords: '照片 相簿 上傳 匯入', match: say('addPhotos'), brief: (a) => (a.ids?.length ? `放 ${a.ids.length} 張照片進相冊` : '挑照片放進相冊'), run: run('addPhotos') }),
    T('find_photos', '找照片', 'read', 'images', '在相冊裡找照片。可以用日期範圍、人物、地點、標籤、顏色、說明，或照片裡讀出來的字找；text 直接放使用者說的話也可以。', P({ text: S('要找什麼，例如「去年夏天在台南的藍色照片」'), from: S('從哪天 YYYY-MM-DD'), to: S('到哪天 YYYY-MM-DD'), person: S('照片裡有誰'), place: S('地點'), fav: B('只找最愛') }), { keywords: '找照片 相片 去年 哪一張', match: say('findPhotos'), run: run('findPhotos') })
  ],
  commands: [
    { id: 'album.add', title: '放照片進來', icon: 'image-plus', keywords: '相冊 匯入 上傳 照片', run: () => go('#/album?add=1') },
    { id: 'album.tidy', title: '找重複與相似的照片', icon: 'copy-check', keywords: '重複 清理 照片 空間', run: () => go('#/album/tidy') }
  ],
  widgets: [{ id: 'album.frame', title: '相框', desc: '每天換一張照片', icon: 'image', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Frame) }],
  samples: async (ctx) => (await import('./samples.mjs')).albumSamples(ctx)
});
