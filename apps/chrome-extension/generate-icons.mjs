import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "fs";

const svg = readFileSync("icons/icon.svg", "utf-8");
const sizes = [16, 48, 128];

for (const size of sizes) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: size },
  });
  const png = resvg.render();
  writeFileSync(`icons/icon${size}.png`, png.asPng());
  console.log(`Generated icon${size}.png (${size}x${size})`);
}
