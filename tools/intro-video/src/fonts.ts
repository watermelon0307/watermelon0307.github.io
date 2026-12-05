import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const defs: [string, string, string, ("normal" | "italic")?][] = [
  ["Noto Serif SC", "NotoSerifSC-400.ttf", "400"],
  ["Noto Serif SC", "NotoSerifSC-600.ttf", "600"],
  ["Noto Serif SC", "NotoSerifSC-900.ttf", "900"],
  ["Noto Sans SC", "NotoSansSC-300.ttf", "300"],
  ["Noto Sans SC", "NotoSansSC-400.ttf", "400"],
  ["Noto Sans SC", "NotoSansSC-500.ttf", "500"],
  ["Cormorant Garamond", "CormorantGaramond-400.ttf", "400"],
  ["Cormorant Garamond", "CormorantGaramond-500.ttf", "500"],
  ["Cormorant Garamond", "CormorantGaramond-600.ttf", "600"],
  ["Cormorant Garamond", "CormorantGaramond-400i.ttf", "400", "italic"],
  ["JetBrains Mono", "JetBrainsMono-400.ttf", "400"],
  ["JetBrains Mono", "JetBrainsMono-500.ttf", "500"],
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
