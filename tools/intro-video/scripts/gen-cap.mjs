// 把 public/cap 底下的擷取清單彙整成 src/cap.gen.json，讓影片程式可以靜態引用。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cap = path.join(root, "public", "cap");
const readJson = (p, d) => {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return d;
  }
};

const stills = {};
for (const s of readJson(path.join(cap, "stills.json"), [])) {
  if (!s || !s.name) continue;
  if (!fs.existsSync(path.join(cap, s.file.replace(/^cap\//, "")))) continue;
  stills[s.name] = {
    file: "cap/" + s.file.replace(/^cap\//, ""),
    w: s.w,
    h: s.h,
    title: s.title ?? "",
    full: s.full ? "cap/" + String(s.full).replace(/^cap\//, "") : null,
    fullH: s.fullH ?? null,
  };
}

const layouts = {};
const ldir = path.join(cap, "layout");
if (fs.existsSync(ldir)) {
  for (const f of fs.readdirSync(ldir)) {
    if (!f.endsWith(".json")) continue;
    const j = readJson(path.join(ldir, f), null);
    if (!j) continue;
    layouts[f.replace(/\.json$/, "")] = {
      viewport: j.viewport,
      elements: (j.elements ?? []).map((e) => ({
        id: e.id,
        kind: e.kind ?? "",
        rect: e.rect,
        file: e.file ? "cap/" + String(e.file).replace(/^cap\//, "") : null,
        radius: e.radius ?? 0,
        text: e.text ?? "",
        side: e.side ?? "",
        opaque: !!e.opaque,
      })),
    };
  }
}

const seqs = {};
for (const s of readJson(path.join(cap, "seq.json"), [])) {
  if (!s || !s.name) continue;
  const dir = "cap/" + String(s.dir).replace(/^cap\//, "").replace(/\/$/, "");
  if (!fs.existsSync(path.join(root, "public", dir))) continue;
  seqs[s.name] = {
    dir,
    pattern: s.pattern ?? "%05d.jpg",
    frames: s.frames,
    fps: s.fps ?? 60,
    w: s.w,
    h: s.h,
    alpha: !!s.alpha,
    note: s.note ?? "",
  };
}

fs.writeFileSync(
  path.join(root, "src", "cap.gen.json"),
  JSON.stringify({ stills, layouts, seqs }, null, 1),
);
console.log(
  `stills ${Object.keys(stills).length} · layouts ${Object.keys(layouts).length} · seqs ${Object.keys(seqs).length}`,
);
