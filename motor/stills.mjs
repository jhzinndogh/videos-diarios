// um bundle, vários quadros (rodar na pasta motor): node stills.mjs <prefixo> <f1,f2,...> [escala]
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition, openBrowser } from "@remotion/renderer";
import path from "path";
const [pre, list, scale = "0.5"] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const chromiumOptions = { gl: "swangle" };
const puppeteerInstance = await openBrowser("chrome", { chromiumOptions });
const opts = { serveUrl, id: "Video", chromiumOptions, puppeteerInstance };
const composition = await selectComposition(opts);
const frames = list.split(",").map(Number).filter((f) => f < composition.durationInFrames);
const t0 = Date.now(); const P = Number(process.env.STILLS_PAR ?? 3);
for (let i = 0; i < frames.length; i += P)
  await Promise.all(frames.slice(i, i + P).map((frame) => renderStill({ ...opts, composition, frame, output: `${pre}${String(frame).padStart(4, "0")}.jpg`, imageFormat: "jpeg", jpegQuality: 85, scale: Number(scale) })));
await puppeteerInstance.close({ silent: true });
console.log("pronto", frames.length, "quadros", (Date.now() - t0) / 1000, "s");
