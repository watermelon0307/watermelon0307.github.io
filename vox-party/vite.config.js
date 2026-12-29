export default {
  publicDir: false,
  base: "./",
  build: {
    outDir: "bundle",
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: "src/main.tsx",
      output: {
        entryFileNames: "app.js",
        assetFileNames: (asset) =>
          asset.names[0]?.endsWith(".css") ? "app.css" : "[name][extname]",
      },
    },
  },
};
