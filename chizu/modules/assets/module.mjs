import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'assets', name: '素材箱', en: 'Assets', icon: 'shapes', tint: 'taro', group: 'small', order: 6, base: import.meta.url, desc: '圖、模型、音效、字體，跟著作者和授權一起收', keywords: '素材 3D 模型 美術 授權 商用 字體 音效 色票 筆刷 GLB PSD CC0',
  load: () => import('./view.mjs'), tools: () => import('./tools.mjs').then((m) => m.tools),
  opens: [{ title: '收進素材箱', icon: 'shapes', exts: ['glb', 'gltf', 'obj', 'stl', 'vrm', 'fbx', 'blend', 'psd', 'ttf', 'otf', 'woff2', 'ase', 'gpl'], run: async ({ id, name }) => (await import('./add.mjs')).fromCabinet(id, name) }],
  commands: [
    { id: 'assets.add', title: '放素材', icon: 'shapes', keywords: '圖片 模型 音效 字體 上傳', run: async () => { go('#/assets'); (await import('./add.mjs')).addFiles(); } },
    { id: 'assets.check', title: '檢查素材授權', icon: 'scale', keywords: '商用 來源 作者', run: () => go('#/assets?right=lack') }
  ]
});
