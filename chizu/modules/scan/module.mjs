import {defineModule} from '../../core/registry.mjs';
import {go} from '../../core/router.mjs';

export default defineModule({
  id:'scan',name:'影像工作室',en:'Image studio',icon:'scan',tint:'cocoa',group:'ai',order:6,
  base:import.meta.url,area:'know',
  desc:'圖片讀字、遮蔽與裁切、影片擷取、轉成 PDF',
  keywords:'掃描儀 掃描 相片 手寫 文字 OCR 截圖 螢幕 照片 影片 影格 時間軸 字幕 PDF',
  commands:[{id:'scan.open',title:'開啟影像工作室',icon:'scan',keywords:'圖片 影片 OCR 字幕 螢幕截圖 手寫 掃描',run:()=>go('#/scan')}]
});
