import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const defs: [string, string, string, ("normal" | "italic")?][] = [
  ["Noto Sans SC", "NotoSansSC-200.ttf", "200"],
  ["Noto Sans SC", "NotoSansSC-300.ttf", "300"],
  ["Noto Sans SC", "NotoSansSC-400.ttf", "400"],
  ["Noto Sans SC", "NotoSansSC-500.ttf", "500"],
  ["Noto Sans SC", "NotoSansSC-600.ttf", "600"],
  ["Noto Sans SC", "NotoSansSC-700.ttf", "700"],
  ["Noto Sans SC", "NotoSansSC-900.ttf", "900"],
  ["Geist", "Geist-300.ttf", "300"],
  ["Geist", "Geist-400.ttf", "400"],
  ["Geist", "Geist-500.ttf", "500"],
  ["Geist", "Geist-600.ttf", "600"],
  ["Geist Mono", "GeistMono-400.ttf", "400"],
  ["Geist Mono", "GeistMono-500.ttf", "500"],
  ["Instrument Serif", "InstrumentSerif-400.ttf", "400"],
  ["Instrument Serif", "InstrumentSerif-400i.ttf", "400", "italic"],
];

export const fontsReady = Promise.all(
  defs.map(([family, file, weight, style]) =>
    loadFont({
      family,
      url: staticFile(`fonts/${file}`),
      weight,
      style: style ?? "normal",
    }),
  ),
);
