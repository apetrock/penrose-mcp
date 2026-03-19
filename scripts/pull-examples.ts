#!/usr/bin/env npx tsx
/**
 * Pulls all Penrose example directories from the upstream GitHub repo.
 * Fetches .domain, .style, .substance files and generates skeleton meta.json.
 *
 * Usage:
 *   npx tsx scripts/pull-examples.ts [--force] [--output domains/]
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve, extname, basename } from "node:path";

const REPO = "penrose/penrose";
const EXAMPLES_PATH = "packages/examples/src";
const API_BASE = "https://api.github.com";

const args = process.argv.slice(2);
const force = args.includes("--force");
let outputDir = resolve("domains");
const outIdx = args.indexOf("--output");
if (outIdx !== -1 && args[outIdx + 1]) outputDir = resolve(args[outIdx + 1]);

const PENROSE_EXTENSIONS = new Set([
  ".domain",
  ".style",
  ".substance",
  ".sub",
  ".sty",
  ".dsl",
]);

const SKIP_ENTRIES = new Set(["index.ts", "registry.json", "registry.test.ts"]);

async function fetchJson(url: string): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "penrose-mcp-pull-examples",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `token ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${res.statusText} for ${url}`);
  }
  return res.json();
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "penrose-mcp-pull-examples" },
  });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} for ${url}`);
  return res.text();
}

interface GitHubEntry {
  name: string;
  path: string;
  type: "file" | "dir";
  download_url: string | null;
}

async function fetchDirRecursive(
  path: string,
): Promise<Array<{ relativePath: string; downloadUrl: string }>> {
  const entries: GitHubEntry[] = await fetchJson(
    `${API_BASE}/repos/${REPO}/contents/${path}?ref=main`,
  );
  const files: Array<{ relativePath: string; downloadUrl: string }> = [];

  for (const entry of entries) {
    if (entry.type === "dir") {
      const subFiles = await fetchDirRecursive(entry.path);
      files.push(...subFiles);
    } else if (entry.type === "file" && entry.download_url) {
      const ext = extname(entry.name).toLowerCase();
      if (PENROSE_EXTENSIONS.has(ext)) {
        const relative = entry.path.replace(`${path}/`, "");
        files.push({ relativePath: relative, downloadUrl: entry.download_url });
      }
    }
  }

  return files;
}

function inferDomainFile(files: string[]): string | null {
  const domainFiles = files.filter(
    (f) => f.endsWith(".domain") || f.endsWith(".dsl"),
  );
  if (domainFiles.length === 1) return domainFiles[0];
  return domainFiles[0] ?? null;
}

function inferStyles(files: string[]): Record<string, { file: string; description: string }> {
  const styleFiles = files.filter(
    (f) => f.endsWith(".style") || f.endsWith(".sty"),
  );
  const styles: Record<string, { file: string; description: string }> = {};
  for (const f of styleFiles) {
    const name = basename(f).replace(/\.(style|sty)$/, "");
    styles[name] = { file: f, description: `Style: ${name}` };
  }
  return styles;
}

function inferExamples(files: string[]): string[] {
  return files.filter(
    (f) => f.endsWith(".substance") || f.endsWith(".sub"),
  );
}

async function main() {
  console.log("Fetching example directories from Penrose repo...");
  const topLevel: GitHubEntry[] = await fetchJson(
    `${API_BASE}/repos/${REPO}/contents/${EXAMPLES_PATH}?ref=main`,
  );

  const dirs = topLevel.filter(
    (e) => e.type === "dir" && !SKIP_ENTRIES.has(e.name),
  );
  console.log(`Found ${dirs.length} example directories.\n`);

  let pulled = 0;
  let skipped = 0;

  for (const dir of dirs) {
    const targetDir = join(outputDir, dir.name);
    const metaPath = join(targetDir, "meta.json");

    if (existsSync(metaPath) && !force) {
      console.log(`  SKIP ${dir.name} (already exists, use --force to overwrite)`);
      skipped++;
      continue;
    }

    console.log(`  Pulling ${dir.name}...`);

    try {
      const files = await fetchDirRecursive(dir.path);

      if (files.length === 0) {
        console.log(`    No Penrose files found, skipping.`);
        skipped++;
        continue;
      }

      // Download all files
      for (const file of files) {
        const filePath = join(targetDir, file.relativePath);
        const fileDir = join(filePath, "..");
        if (!existsSync(fileDir)) mkdirSync(fileDir, { recursive: true });

        const content = await fetchText(file.downloadUrl);
        writeFileSync(filePath, content, "utf-8");
      }

      const relativePaths = files.map((f) => f.relativePath);

      const domainFile = inferDomainFile(relativePaths);
      const styles = inferStyles(relativePaths);
      const examples = inferExamples(relativePaths);

      const meta = {
        name: dir.name,
        description: `Upstream Penrose example: ${dir.name}`,
        domain: domainFile ?? "",
        styles,
        examples,
      };

      writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf-8");
      console.log(
        `    ${files.length} files, domain=${domainFile ?? "(none)"}, ${Object.keys(styles).length} styles, ${examples.length} examples`,
      );
      pulled++;
    } catch (err) {
      console.error(`    ERROR: ${err instanceof Error ? err.message : err}`);
      skipped++;
    }
  }

  console.log(`\nDone. Pulled: ${pulled}, Skipped: ${skipped}`);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
