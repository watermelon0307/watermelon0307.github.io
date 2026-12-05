import { bar } from "./kit/time";

/** 各幕開始時間（秒），全部對在配樂的小節線上。 */
export const T = {
  open: 0,
  hero: bar(8), // 14.49 低音進來
  chat: bar(16), // 28.61 安靜段
  live: bar(24), // 42.70 鼓點回來
  music: bar(32), // 56.84
  chars: bar(40), // 70.91
  play: bar(48), // 85.08
  finale: bar(56), // 99.17 全曲高潮
  hush: bar(60), // 106.25 收
  logo: bar(62), // 109.88 最後一擊
  end: 120,
};

/** 各幕在大畫布上的位置（鏡頭在它們之間滑行）。 */
export const P = {
  open: { x: 0, y: 0 },
  hero: { x: 0, y: 1500 },
  chat: { x: 2500, y: 1500 },
  live: { x: 2500, y: 3000 },
  music: { x: 5000, y: 3000 },
  chars: { x: 5000, y: 1500 },
  play: { x: 7500, y: 1500 },
  finale: { x: 10000, y: 1500 },
};
