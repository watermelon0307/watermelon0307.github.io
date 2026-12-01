# 身份卡的立繪：從「遊戲完整設計」那張設計稿上把 20 張角色立繪與卡背中央的狼月裁出來，用 Real-ESRGAN（動漫）放大 8 倍。
# python3 portraits.py <設計稿.png（1536×1024）> <RealESRGAN_x4plus_anime_6B.pth> <輸出資料夾，例如 ../../assets/werewolf/cards>
# 不需要 torch：esrgan.py 直接讀權重、用 numpy 跑。每張第二遍大約一分鐘。
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from esrgan import Upscaler

BOX = {  # 設計稿上每張立繪的範圍（x0, y0, x1, y1）
    'villager': (80, 362, 165, 490), 'seer': (327, 362, 413, 490), 'witch': (575, 362, 660, 490), 'guard': (813, 362, 900, 490), 'hunter': (1050, 362, 1138, 490), 'idiot': (1288, 362, 1375, 490),
    'knight': (80, 506, 165, 633), 'dreamer': (340, 506, 428, 633), 'gravedigger': (595, 506, 682, 633), 'magician': (860, 506, 948, 633),
    'wolf': (75, 664, 152, 790), 'whitewolf': (275, 664, 360, 790), 'wolfbeauty': (468, 664, 545, 790), 'dreadknight': (650, 664, 730, 790), 'gargoyle': (837, 664, 905, 790), 'wolfwitch': (995, 664, 1070, 790),
    'cupid': (92, 832, 180, 986), 'thief': (358, 832, 445, 986), 'piper': (615, 832, 705, 986), 'fox': (885, 832, 975, 986)
}
INSET = 7                                  # 往內縮，避開立繪外面那圈金框
BACK = (1151, 552, 1223, 668)              # 卡背「經典·狼月」中間那一塊（避開邊框與左下角壓到的標籤）

if __name__ == '__main__':
    sheet, weights, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
    up = Upscaler(weights); im = Image.open(sheet).convert('RGB')
    jobs = {k: (x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET) for k, (x0, y0, x1, y1) in BOX.items()}; jobs['back'] = BACK
    for k, box in jobs.items():
        a = up(np.asarray(im.crop(box)))                                  # 4 倍
        b = up(a)                                                         # 再 4 倍
        Image.fromarray(b).resize((a.shape[1] * 2, a.shape[0] * 2), Image.LANCZOS).save(os.path.join(out, k + '.webp'), quality=88, method=6)   # 縮回一半＝8 倍
        print(k, a.shape[1] * 2, 'x', a.shape[0] * 2, flush=True)
