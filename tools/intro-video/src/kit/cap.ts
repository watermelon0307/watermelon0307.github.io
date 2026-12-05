import { staticFile } from "remotion";
import data from "../cap.gen.json";

export type StillInfo = {
  file: string;
  w: number;
  h: number;
  title: string;
  full: string | null;
  fullH: number | null;
};
export type LayoutEl = {
  id: string;
  kind: string;
  rect: { x: number; y: number; w: number; h: number };
  file: string | null;
  radius: number;
  text: string;
  side: string;
  opaque: boolean;
};
export type SeqInfo = {
  dir: string;
  pattern: string;
  frames: number;
  fps: number;
  w: number;
  h: number;
  alpha: boolean;
  note: string;
};

const d = data as unknown as {
  stills: Record<string, StillInfo>;
  layouts: Record<string, { elements: LayoutEl[] }>;
  seqs: Record<string, SeqInfo>;
};

export const still = (name: string): StillInfo | null => d.stills[name] ?? null;
export const layout = (name: string): LayoutEl[] =>
  d.layouts[name]?.elements ?? [];
export const el = (page: string, id: string): LayoutEl | null =>
  layout(page).find((e) => e.id === id) ?? null;
export const seq = (name: string): SeqInfo | null => d.seqs[name] ?? null;

/** 影格序列在某個（片段內）秒數對應的檔案。 */
export const seqFrame = (info: SeqInfo, sec: number, loop = false) => {
  let i = Math.round(sec * info.fps);
  if (loop) i = ((i % info.frames) + info.frames) % info.frames;
  i = Math.min(info.frames - 1, Math.max(0, i));
  const n = String(i + 1);
  const m = /%0(\d)d/.exec(info.pattern);
  const padded = m ? n.padStart(Number(m[1]), "0") : n;
  return staticFile(`${info.dir}/${info.pattern.replace(/%0\dd/, padded)}`);
};
