import { DomainRegistry } from "../src/core/registry.js";
import { renderDiagram } from "../src/core/renderer.js";

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  FAIL: ${msg}`);
    failed++;
  }
}

async function testRegistry() {
  console.log("\n--- Registry Tests ---");

  const registry = new DomainRegistry();
  const domains = registry.listDomains();

  assert(domains.length === 4, `Found ${domains.length} domains (expected 4)`);

  const names = domains.map((d) => d.name).sort();
  assert(
    JSON.stringify(names) ===
      JSON.stringify(["euclidean-geometry", "graphs", "linear-algebra", "set-theory"]),
    `Domain names: ${names.join(", ")}`,
  );

  const setInfo = registry.getDomainInfo("set-theory");
  assert(setInfo !== null, "set-theory domain info exists");
  assert(
    Object.keys(setInfo!.styles).includes("venn"),
    "set-theory has venn style",
  );
  assert(setInfo!.examples.length > 0, "set-theory has examples");

  const domainText = registry.getDomainText("set-theory");
  assert(domainText !== null && domainText.includes("type Set"), "Domain text contains 'type Set'");

  const styleText = registry.getStyleText("set-theory", "venn");
  assert(styleText !== null && styleText.includes("forall Set"), "Venn style contains 'forall Set'");

  const resources = registry.getAllResourceUris();
  assert(resources.length > 0, `Found ${resources.length} resource URIs`);

  const resolved = registry.resolveResourceUri("penrose://domains/set-theory/set-theory.domain");
  assert(resolved !== null && resolved.includes("type Set"), "Resource URI resolves correctly");
}

async function testRenderer() {
  console.log("\n--- Renderer Tests ---");

  const registry = new DomainRegistry();
  const info = registry.getDomainInfo("set-theory")!;

  const result = await renderDiagram({
    domain: info.domainContent,
    style: info.styles.venn.content,
    substance: `Set A, B
Subset(B, A)
AutoLabel All`,
    variation: "test-seed",
  });

  assert(result.svg.includes("<svg"), "SVG output contains <svg tag");
  assert(result.svg.length > 100, `SVG output is ${result.svg.length} chars`);
  assert(result.variation === "test-seed", "Variation seed preserved");
  assert(result.trio.domain.includes("type Set"), "Trio domain preserved");
}

async function main() {
  console.log("Penrose MCP -- End-to-End Tests\n");

  try {
    await testRegistry();
  } catch (err) {
    console.error("Registry tests threw:", err);
    failed++;
  }

  try {
    await testRenderer();
  } catch (err) {
    console.error("Renderer tests threw:", err);
    failed++;
  }

  console.log(`\n--- Results: ${passed} passed, ${failed} failed ---`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
