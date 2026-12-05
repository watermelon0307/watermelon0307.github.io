export const W = 1920;
export const H = 1080;
export const FPS = 60;
export const DUR = 120; // 秒

/**
 * 清透的淺色：跟 App 的預設主題一樣是藍白、霧面玻璃。
 * ink 是深色字，accent 色都調深一點，放在淺底上才讀得清楚。
 */
export const C = {
  deep: "#E8EEF6",
  bg: "#F5F8FC",
  bg2: "#E3EAF4",
  night: "#05080F", // 只給開場（真實的開場動畫是夜景）
  paper: "#FFFFFF",
  ink: "#182030",
  mute: "#6A778B",
  faint: "rgba(24,32,48,0.08)",
  blue: "#4A78D0",
  gold: "#B08646",
  rose: "#D06A90",
  violet: "#7766D2",
  teal: "#2C9A8C",
};

/** 中文一律無襯線；英文：Geist（產品感的標籤、數字）＋ Instrument Serif 斜體（點綴用的英文句子） */
export const F = {
  sans: "'Noto Sans SC', sans-serif",
  /** 舊的「襯線標題」也改成無襯線，整片統一 */
  serif: "'Noto Sans SC', sans-serif",
  en: "'Geist', 'Noto Sans SC', sans-serif",
  latin: "'Instrument Serif', 'Noto Sans SC', serif",
  mono: "'Geist Mono', 'Geist', monospace",
};
