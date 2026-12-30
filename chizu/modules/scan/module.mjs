import {defineModule} from '../../core/registry.mjs';
import {go} from '../../core/router.mjs';

export default defineModule({
  id:'scan',name:'影像工具',en:'Image tools',icon:'scan',tint:'cocoa',group:'ai',order:6,
  base:import.meta.url,area:'know',
  desc:'裁切、遮蔽、文字辨識、轉 PDF',
  keywords:'掃描儀 掃描 相片 手寫 文字 OCR 截圖 螢幕 照片 影片 影格 時間軸 字幕 PDF 拼貼 長截圖 長圖拼接 Long Stitch',
  commands:[{id:'scan.open',title:'開啟影像工具',icon:'scan',keywords:'圖片 影片 OCR 字幕 螢幕截圖 手寫 掃描',run:()=>go('#/scan')},
    {id:'scan.stitch',title:'長圖拼接',icon:'rows-2',keywords:'拼圖 拼接 長截圖 滾動錄影 聊天截圖 Long Stitch',run:()=>go('#/scan?tool=stitch')}]
});
