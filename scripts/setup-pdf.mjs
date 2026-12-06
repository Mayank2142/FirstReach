import { cp, mkdir } from "node:fs/promises";

const packageRoot = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const assets = new URL("../public/pdfjs/", import.meta.url);
await mkdir(assets, { recursive: true });
await Promise.all([
  ...["cmaps", "standard_fonts", "wasm", "iccs"].map((directory) =>
    cp(new URL(directory + "/", packageRoot), new URL(directory + "/", assets), { recursive: true })),
  cp(new URL("LICENSE", packageRoot), new URL("LICENSE", assets)),
]);
