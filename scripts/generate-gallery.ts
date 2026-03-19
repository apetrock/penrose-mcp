#!/usr/bin/env npx tsx
/**
 * Generates an HTML gallery from cached SVG renders.
 * Usage: npx tsx scripts/generate-gallery.ts [--cache-dir .cache/renders] [--output gallery.html]
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
let cacheDir = resolve(".cache/renders");
let outputFile = "gallery.html";

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--cache-dir" && args[i + 1]) cacheDir = resolve(args[++i]);
  if (args[i] === "--output" && args[i + 1]) outputFile = resolve(args[++i]);
}

if (!existsSync(cacheDir)) {
  console.error(`Cache directory not found: ${cacheDir}`);
  console.error("Render some diagrams first to populate the cache.");
  process.exit(1);
}

const svgFiles = readdirSync(cacheDir).filter((f) => f.endsWith(".svg"));

if (svgFiles.length === 0) {
  console.error("No cached SVGs found.");
  process.exit(1);
}

const svgCards = svgFiles.map((file) => {
  const svg = readFileSync(join(cacheDir, file), "utf-8");
  const b64 = Buffer.from(svg).toString("base64");
  return `
    <div class="card">
      <img src="data:image/svg+xml;base64,${b64}" alt="${file}">
      <p>${file}</p>
    </div>`;
}).join("\n");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Penrose Render Gallery</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, sans-serif; background: #f5f5f5; padding: 2rem; }
  h1 { margin-bottom: 1.5rem; color: #333; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.5rem; }
  .card {
    background: #fff; border-radius: 8px; padding: 1rem;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1); overflow: hidden;
  }
  .card img { width: 100%; height: auto; border-radius: 4px; }
  .card p { margin-top: 0.75rem; font-size: 0.85rem; color: #666; word-break: break-all; }
</style>
</head>
<body>
<h1>Penrose Render Gallery (${svgFiles.length} diagrams)</h1>
<div class="grid">
${svgCards}
</div>
</body>
</html>`;

writeFileSync(outputFile, html, "utf-8");
console.log(`Gallery written to ${outputFile} (${svgFiles.length} diagrams)`);
