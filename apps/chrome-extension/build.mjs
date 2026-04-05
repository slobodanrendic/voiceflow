import * as esbuild from "esbuild";
import { cpSync, mkdirSync } from "fs";

const watch = process.argv.includes("--watch");

// Ensure dist exists
mkdirSync("dist", { recursive: true });
mkdirSync("dist/icons", { recursive: true });

// Copy static assets into dist/ so Chrome can load dist/ directly
cpSync("manifest.json", "dist/manifest.json");
cpSync("popup.html", "dist/popup.html");
cpSync("popup.css", "dist/popup.css");
cpSync("dictation.html", "dist/dictation.html");
cpSync("dictation.css", "dist/dictation.css");
cpSync("onboarding.html", "dist/onboarding.html");
cpSync("privacy-policy.html", "dist/privacy-policy.html");
cpSync("icons", "dist/icons", { recursive: true });

const shared = {
  bundle: true,
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  target: "chrome120",
};

const entries = [
  { entryPoints: ["src/content.ts"], outfile: "dist/content.js" },
  { entryPoints: ["src/background.ts"], outfile: "dist/background.js" },
  { entryPoints: ["src/popup.ts"], outfile: "dist/popup.js" },
  { entryPoints: ["src/dictation.ts"], outfile: "dist/dictation.js" },
];

if (watch) {
  for (const entry of entries) {
    const ctx = await esbuild.context({ ...shared, ...entry });
    await ctx.watch();
  }
  console.log("Watching for changes...");
} else {
  for (const entry of entries) {
    await esbuild.build({ ...shared, ...entry });
  }
  console.log("Build complete.");
}
