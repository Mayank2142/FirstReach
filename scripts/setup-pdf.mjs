import { spawnSync } from "node:child_process";
import { cp, mkdir, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const release = "6.5.438";
const cache = new URL("../.pdf-cache/", import.meta.url);
const vendor = new URL("../public/pdfjs/", import.meta.url);
await mkdir(cache, { recursive: true });
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Run npm run setup:pdf so Node can find the npm executable.");
const download = spawnSync(process.execPath, [npmCli, "install", "--prefix", fileURLToPath(cache),
  "--ignore-scripts", "--omit=optional", "--no-audit", "--no-fund", "--save-exact", `pdfjs-dist@${release}`],
{ stdio: "inherit" });
if (download.status !== 0) process.exit(download.status ?? 1);

const packageRoot = new URL("node_modules/pdfjs-dist/", cache);
const manifest = JSON.parse(await readFile(new URL("package.json", packageRoot), "utf8"));
if (manifest.name !== "pdfjs-dist" || manifest.version !== release) throw new Error("Unexpected PDF.js package identity.");
await mkdir(new URL("build/", vendor), { recursive: true });
const modules = (await readdir(new URL("build/", packageRoot))).filter((file) => /^pdf(?:\.(?:worker|renderer))?\.mjs$/.test(file));
if (!modules.includes("pdf.mjs") || !modules.includes("pdf.worker.mjs")) throw new Error("Required PDF.js modules are unavailable.");
for (const module of modules) await cp(new URL(`build/${module}`, packageRoot), new URL(`build/${module}`, vendor));
for (const directory of ["cmaps", "standard_fonts", "wasm"]) {
  await cp(new URL(`${directory}/`, packageRoot), new URL(`${directory}/`, vendor), { recursive: true });
}
await cp(new URL("LICENSE", packageRoot), new URL("LICENSE", vendor));
console.log(`Prepared same-origin PDF.js ${release}. Run npm run build to include the parser in the preview.`);
