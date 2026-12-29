import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8");
const uri = (p) =>
  "data:" +
  {
    webp: "image/webp",
    mp3: "audio/mpeg",
    woff2: "font/woff2",
    svg: "image/svg+xml",
  }[p.split(".").pop()] +
  ";base64," +
  readFileSync(p).toString("base64");
const assets = Object.fromEntries(
  readdirSync("public")
    .filter((n) => n !== "hero.webp" && /\.(webp|mp3)$/.test(n))
    .map((n) => [n, uri("public/" + n)]),
);
const css = read("bundle/app.css").replace(
  /url\(\.\/([\w.-]+)\)/g,
  (_, f) => "url(" + uri("bundle/" + f) + ")",
);
const script = read("bundle/app.js").replace(/<\/script/gi, "<\\/script");
const licenses = readdirSync("public")
  .filter((n) => n.endsWith(".txt"))
  .map((n) => read("public/" + n))
  .join("\n");
writeFileSync(
  process.argv[2] || "VOX-PARTY.html",
  read("index.html")
    .replace(
      /<link.*?<\/head>/s,
      () =>
        '<link rel="icon" href="' +
        uri("public/icon.svg") +
        '"><style>' +
        css +
        "</style></head>",
    )
    .replace(
      /<script.*?<\/script>/s,
      () =>
        "<script>window.voxAssets=" +
        JSON.stringify(assets) +
        '</script><script type="module">' +
        script +
        "</script><!--" +
        licenses +
        "-->",
    ),
);
