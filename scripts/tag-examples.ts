#!/usr/bin/env npx tsx
/**
 * Tag coverage report for Penrose domain examples.
 * Reports which domains have tags and which are untagged.
 *
 * Usage:
 *   npx tsx scripts/tag-examples.ts [--domains-dir domains/]
 *
 * This script does NOT generate tags itself -- that's done by an LLM
 * analyzing each example in Cursor. This is just a reporting tool.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
let domainsDir = resolve("domains");
const dirIdx = args.indexOf("--domains-dir");
if (dirIdx !== -1 && args[dirIdx + 1]) domainsDir = resolve(args[dirIdx + 1]);

if (!existsSync(domainsDir)) {
  console.error(`Domains directory not found: ${domainsDir}`);
  process.exit(1);
}

const TAG_CATEGORIES = [
  "techniques",
  "domains",
  "adjacent_domains",
  "visual_patterns",
  "complexity",
  "use_cases",
  "key_constraints",
];

const entries = readdirSync(domainsDir, { withFileTypes: true });
let tagged = 0;
let untagged = 0;
let partial = 0;

const untaggedList: string[] = [];
const partialList: Array<{ name: string; missing: string[] }> = [];

for (const entry of entries) {
  if (!entry.isDirectory()) continue;

  const metaPath = join(domainsDir, entry.name, "meta.json");
  if (!existsSync(metaPath)) {
    untagged++;
    untaggedList.push(`${entry.name} (no meta.json)`);
    continue;
  }

  const meta = JSON.parse(readFileSync(metaPath, "utf-8"));

  if (!meta.tags || Object.keys(meta.tags).length === 0) {
    untagged++;
    untaggedList.push(entry.name);
    continue;
  }

  const missing = TAG_CATEGORIES.filter(
    (cat) => !(cat in meta.tags) || (Array.isArray(meta.tags[cat]) && meta.tags[cat].length === 0),
  );

  if (missing.length > 0) {
    partial++;
    partialList.push({ name: entry.name, missing });
  } else {
    tagged++;
  }
}

const total = tagged + untagged + partial;

console.log(`\nTag Coverage Report`);
console.log(`${"=".repeat(40)}`);
console.log(`Total domains: ${total}`);
console.log(`  Fully tagged: ${tagged}`);
console.log(`  Partially tagged: ${partial}`);
console.log(`  Untagged: ${untagged}`);
console.log();

if (untaggedList.length > 0) {
  console.log(`Untagged domains:`);
  for (const name of untaggedList) {
    console.log(`  - ${name}`);
  }
  console.log();
}

if (partialList.length > 0) {
  console.log(`Partially tagged domains:`);
  for (const { name, missing } of partialList) {
    console.log(`  - ${name}: missing [${missing.join(", ")}]`);
  }
  console.log();
}

if (untagged > 0 || partial > 0) {
  console.log(
    `To tag examples, ask your LLM to read each domain's files and generate tags.`,
  );
}
