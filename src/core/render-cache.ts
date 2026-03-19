import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_CACHE_DIR = resolve(__dirname, "../../.cache/renders");

export class RenderCache {
  private cacheDir: string;

  constructor(cacheDir?: string) {
    this.cacheDir = cacheDir ?? DEFAULT_CACHE_DIR;
    if (!existsSync(this.cacheDir)) {
      mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  private computeKey(
    domain: string,
    style: string,
    substance: string,
    variation: string,
  ): string {
    const hash = createHash("sha256");
    hash.update(domain);
    hash.update("\0");
    hash.update(style);
    hash.update("\0");
    hash.update(substance);
    hash.update("\0");
    hash.update(variation);
    return hash.digest("hex").slice(0, 16);
  }

  get(
    domain: string,
    style: string,
    substance: string,
    variation: string,
  ): string | null {
    const key = this.computeKey(domain, style, substance, variation);
    const path = join(this.cacheDir, `${key}.svg`);
    if (existsSync(path)) {
      return readFileSync(path, "utf-8");
    }
    return null;
  }

  put(
    domain: string,
    style: string,
    substance: string,
    variation: string,
    svg: string,
  ): void {
    const key = this.computeKey(domain, style, substance, variation);
    const path = join(this.cacheDir, `${key}.svg`);
    writeFileSync(path, svg, "utf-8");
  }

  has(
    domain: string,
    style: string,
    substance: string,
    variation: string,
  ): boolean {
    const key = this.computeKey(domain, style, substance, variation);
    return existsSync(join(this.cacheDir, `${key}.svg`));
  }

  listCachedFiles(): string[] {
    if (!existsSync(this.cacheDir)) return [];
    return readdirSync(this.cacheDir).filter((f) => f.endsWith(".svg"));
  }

  getCacheDir(): string {
    return this.cacheDir;
  }
}
