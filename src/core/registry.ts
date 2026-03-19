import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DomainMeta, DomainInfo, DomainTags, StyleInfo } from "./types.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_DOMAINS_DIR = resolve(__dirname, "../../domains");

export class DomainRegistry {
  private domainsDir: string;
  private domains = new Map<string, DomainMeta>();

  constructor(domainsDir?: string) {
    this.domainsDir = domainsDir ?? DEFAULT_DOMAINS_DIR;
    this.scan();
  }

  private scan(): void {
    if (!existsSync(this.domainsDir)) return;

    const entries = readdirSync(this.domainsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const metaPath = join(this.domainsDir, entry.name, "meta.json");
      if (!existsSync(metaPath)) continue;

      const raw = readFileSync(metaPath, "utf-8");
      const meta: DomainMeta = JSON.parse(raw);
      this.domains.set(meta.name, meta);
    }
  }

  listDomains(): Array<{ name: string; description: string; styles: string[] }> {
    return Array.from(this.domains.values()).map((d) => ({
      name: d.name,
      description: d.description,
      styles: Object.keys(d.styles),
    }));
  }

  getDomainInfo(name: string): DomainInfo | null {
    const meta = this.domains.get(name);
    if (!meta) return null;

    const domainDir = join(this.domainsDir, name);

    const domainContent = readFileSync(
      join(domainDir, meta.domain),
      "utf-8",
    );

    const styles: Record<string, StyleInfo & { content: string }> = {};
    for (const [styleName, styleInfo] of Object.entries(meta.styles)) {
      styles[styleName] = {
        ...styleInfo,
        content: readFileSync(join(domainDir, styleInfo.file), "utf-8"),
      };
    }

    const examples = meta.examples.map((exPath) => ({
      file: exPath,
      content: readFileSync(join(domainDir, exPath), "utf-8"),
    }));

    return {
      name: meta.name,
      description: meta.description,
      domainContent,
      styles,
      examples,
    };
  }

  getDomainText(name: string): string | null {
    const meta = this.domains.get(name);
    if (!meta) return null;
    return readFileSync(
      join(this.domainsDir, name, meta.domain),
      "utf-8",
    );
  }

  getStyleText(domainName: string, styleName: string): string | null {
    const meta = this.domains.get(domainName);
    if (!meta) return null;
    const styleInfo = meta.styles[styleName];
    if (!styleInfo) return null;
    return readFileSync(
      join(this.domainsDir, domainName, styleInfo.file),
      "utf-8",
    );
  }

  getExampleText(domainName: string, exampleFile: string): string | null {
    const meta = this.domains.get(domainName);
    if (!meta) return null;
    const filePath = join(this.domainsDir, domainName, exampleFile);
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath, "utf-8");
  }

  /**
   * Get all resource URIs for exposing as MCP resources.
   */
  getAllResourceUris(): Array<{ uri: string; name: string; mimeType: string; description: string }> {
    const resources: Array<{ uri: string; name: string; mimeType: string; description: string }> = [];

    for (const [name, meta] of this.domains) {
      resources.push({
        uri: `penrose://domains/${name}/${meta.domain}`,
        name: `${name} domain`,
        mimeType: "text/plain",
        description: `Domain definition for ${name}`,
      });

      for (const [styleName, styleInfo] of Object.entries(meta.styles)) {
        resources.push({
          uri: `penrose://domains/${name}/${styleInfo.file}`,
          name: `${name}/${styleName} style`,
          mimeType: "text/plain",
          description: styleInfo.description,
        });
      }

      for (const exPath of meta.examples) {
        resources.push({
          uri: `penrose://domains/${name}/${exPath}`,
          name: `${name} example: ${exPath}`,
          mimeType: "text/plain",
          description: `Example substance program for ${name}`,
        });
      }
    }

    return resources;
  }

  /**
   * Search examples by tags and/or free-text query.
   */
  searchExamples(
    query?: string,
    tags?: string[],
    category?: keyof DomainTags,
  ): Array<{
    name: string;
    description: string;
    tags: DomainTags;
    styles: string[];
    score: number;
  }> {
    const results: Array<{
      name: string;
      description: string;
      tags: DomainTags;
      styles: string[];
      score: number;
    }> = [];

    for (const [name, meta] of this.domains) {
      const domainTags = meta.tags ?? {};
      let score = 0;

      if (tags && tags.length > 0) {
        const allTagValues = this.flattenTags(domainTags);
        const hits = tags.filter((t) =>
          allTagValues.some((v) => v.toLowerCase().includes(t.toLowerCase())),
        );
        if (hits.length === 0) continue;
        score += hits.length * 10;
      }

      if (category && domainTags[category]) {
        score += 5;
      }

      if (query) {
        const lower = query.toLowerCase();
        const allText = [
          meta.name,
          meta.description,
          ...this.flattenTags(domainTags),
        ]
          .join(" ")
          .toLowerCase();
        if (allText.includes(lower)) {
          score += 5;
        } else if (!tags || tags.length === 0) {
          continue;
        }
      }

      if (!query && (!tags || tags.length === 0)) {
        score = 1;
      }

      results.push({
        name,
        description: meta.description,
        tags: domainTags,
        styles: Object.keys(meta.styles),
        score,
      });
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Get all unique tags grouped by category across all domains.
   */
  getAllTags(): Record<string, string[]> {
    const tagSets: Record<string, Set<string>> = {};

    for (const [, meta] of this.domains) {
      if (!meta.tags) continue;
      for (const [key, value] of Object.entries(meta.tags)) {
        if (!tagSets[key]) tagSets[key] = new Set();
        if (Array.isArray(value)) {
          for (const v of value) tagSets[key].add(v);
        } else if (typeof value === "string") {
          tagSets[key].add(value);
        }
      }
    }

    const result: Record<string, string[]> = {};
    for (const [key, set] of Object.entries(tagSets)) {
      result[key] = Array.from(set).sort();
    }
    return result;
  }

  private flattenTags(tags: DomainTags): string[] {
    const values: string[] = [];
    for (const v of Object.values(tags)) {
      if (Array.isArray(v)) values.push(...v);
      else if (typeof v === "string") values.push(v);
    }
    return values;
  }

  resolveResourceUri(uri: string): string | null {
    const match = uri.match(/^penrose:\/\/domains\/([^/]+)\/(.+)$/);
    if (!match) return null;
    const [, domainName, filePath] = match;
    const fullPath = join(this.domainsDir, domainName, filePath);
    if (!existsSync(fullPath)) return null;
    return readFileSync(fullPath, "utf-8");
  }
}
