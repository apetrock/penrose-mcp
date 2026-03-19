#!/usr/bin/env node

import { Command } from "commander";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DomainRegistry } from "../core/registry.js";
import { renderDiagram } from "../core/renderer.js";

const program = new Command();

program
  .name("penrose-render")
  .description("Render Penrose diagrams from the command line")
  .version("0.1.0");

program
  .command("render")
  .description("Render a diagram to SVG")
  .requiredOption("-d, --domain <name>", "Domain name (from registry) or path to .domain file")
  .requiredOption("-s, --style <name>", "Style name (from registry) or path to .style file")
  .requiredOption("-S, --substance <text>", "Substance program text or path to .substance file")
  .option("-o, --out <path>", "Output SVG file path (default: stdout)")
  .option("-v, --variation <seed>", "Variation seed for layout randomization")
  .option("--domains-dir <path>", "Custom domains directory")
  .action(async (opts) => {
    try {
      const registry = new DomainRegistry(opts.domainsDir);

      let domainText: string;
      let styleText: string;
      let substanceText: string;

      // Resolve domain: check registry first, then treat as file path
      const domainInfo = registry.getDomainInfo(opts.domain);
      if (domainInfo) {
        domainText = domainInfo.domainContent;
        // Resolve style from registry
        const styleEntry = domainInfo.styles[opts.style];
        if (styleEntry) {
          styleText = styleEntry.content;
        } else if (opts.style.includes(".")) {
          styleText = readFileSync(resolve(opts.style), "utf-8");
        } else {
          const available = Object.keys(domainInfo.styles).join(", ");
          throw new Error(
            `Style "${opts.style}" not found in domain "${opts.domain}". Available: ${available}`,
          );
        }
      } else if (opts.domain.includes(".")) {
        domainText = readFileSync(resolve(opts.domain), "utf-8");
        styleText = readFileSync(resolve(opts.style), "utf-8");
      } else {
        const available = registry.listDomains().map((d) => d.name).join(", ");
        throw new Error(
          `Domain "${opts.domain}" not found. Available: ${available || "(none)"}`,
        );
      }

      // Substance: if it looks like a file path, read it; otherwise treat as inline
      if (opts.substance.endsWith(".substance") || opts.substance.endsWith(".sub")) {
        substanceText = readFileSync(resolve(opts.substance), "utf-8");
      } else {
        substanceText = opts.substance;
      }

      const result = await renderDiagram({
        domain: domainText,
        style: styleText,
        substance: substanceText,
        variation: opts.variation,
      });

      if (opts.out) {
        writeFileSync(resolve(opts.out), result.svg, "utf-8");
        console.error(`SVG written to ${opts.out}`);
      } else {
        process.stdout.write(result.svg);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Error: ${msg}`);
      process.exit(1);
    }
  });

program
  .command("list-domains")
  .description("List available diagram domains")
  .option("--domains-dir <path>", "Custom domains directory")
  .action((opts) => {
    const registry = new DomainRegistry(opts.domainsDir);
    const domains = registry.listDomains();

    if (domains.length === 0) {
      console.log("No domains found.");
      return;
    }

    for (const d of domains) {
      console.log(`\n${d.name}`);
      console.log(`  ${d.description}`);
      console.log(`  Styles: ${d.styles.join(", ")}`);
    }
  });

program
  .command("domain-info <name>")
  .description("Show detailed info about a domain")
  .option("--domains-dir <path>", "Custom domains directory")
  .action((name, opts) => {
    const registry = new DomainRegistry(opts.domainsDir);
    const info = registry.getDomainInfo(name);

    if (!info) {
      console.error(`Domain "${name}" not found.`);
      process.exit(1);
    }

    console.log(`Domain: ${info.name}`);
    console.log(`Description: ${info.description}`);
    console.log(`\n--- Domain Definition ---`);
    console.log(info.domainContent);

    for (const [styleName, style] of Object.entries(info.styles)) {
      console.log(`\n--- Style: ${styleName} ---`);
      console.log(`Description: ${style.description}`);
      console.log(style.content);
    }

    for (const example of info.examples) {
      console.log(`\n--- Example: ${example.file} ---`);
      console.log(example.content);
    }
  });

program.parse();
