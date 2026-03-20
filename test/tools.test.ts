import { DomainRegistry } from "../src/core/registry.js";
import { renderDiagram, validateProgram } from "../src/core/renderer.js";
import { RenderCache } from "../src/core/render-cache.js";
import {
  getShapeInfo,
  getAllShapeTypes,
  SHAPE_CATALOG,
} from "../src/core/shape-catalog.js";
import { constrDict, objDict, compDict } from "@penrose/core";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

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

function assertThrows(fn: () => void, msg: string) {
  try {
    fn();
    console.error(`  FAIL: ${msg} (did not throw)`);
    failed++;
  } catch {
    console.log(`  PASS: ${msg}`);
    passed++;
  }
}

// ---- Registry + Tag Tests ----

async function testRegistryTags() {
  console.log("\n--- Registry Tag Tests ---");
  const registry = new DomainRegistry();

  const allTags = registry.getAllTags();
  assert(Object.keys(allTags).length > 0, "getAllTags returns non-empty result");
  assert("techniques" in allTags, "Tags include 'techniques' category");
  assert("domains" in allTags, "Tags include 'domains' category");

  const results = registry.searchExamples(undefined, ["constraints"]);
  assert(results.length > 0, `Tag search for 'constraints' found ${results.length} results`);
  assert(results[0].domainName !== undefined, "Results have domainName field");
  assert(results[0].substanceContent !== undefined, "Results include substance content");

  const textResults = registry.searchExamples("graph");
  assert(textResults.length > 0, `Text search for 'graph' found ${textResults.length} results`);

  const emptyResults = registry.searchExamples(undefined, ["nonexistent-tag-xyz"]);
  assert(emptyResults.length === 0, "Search for nonexistent tag returns empty");

  const allResults = registry.searchExamples();
  assert(allResults.length >= 5, `Empty search returns all ${allResults.length} examples (expected 5+)`);
}

// ---- Render Diagnostics Tests ----

async function testRenderDiagnostics() {
  console.log("\n--- Render Diagnostics Tests ---");
  const registry = new DomainRegistry();
  const info = registry.getDomainInfo("set-theory")!;

  const result = await renderDiagram({
    domain: info.domainContent,
    style: info.styles.venn.content,
    substance: `Set A, B\nSubset(B, A)\nAutoLabel All`,
    variation: "diag-test",
  });

  assert(result.diagnostics !== undefined, "Result includes diagnostics");
  assert(
    typeof result.diagnostics.optimizerStatus === "string",
    `Optimizer status: ${result.diagnostics.optimizerStatus}`,
  );
  assert(
    typeof result.diagnostics.totalEnergy === "number",
    `Total energy: ${result.diagnostics.totalEnergy}`,
  );
  assert(
    Array.isArray(result.diagnostics.constraintEnergies),
    `Constraint energies: ${result.diagnostics.constraintEnergies.length} entries`,
  );
  assert(
    Array.isArray(result.diagnostics.objectiveEnergies),
    `Objective energies: ${result.diagnostics.objectiveEnergies.length} entries`,
  );
  assert(
    Array.isArray(result.diagnostics.warnings),
    "Warnings is an array",
  );

  for (const c of result.diagnostics.constraintEnergies) {
    assert(typeof c.name === "string" && c.name.length > 0, `Constraint has name: ${c.name}`);
    assert(typeof c.energy === "number", `Constraint has energy: ${c.energy}`);
  }
}

// ---- Validate Program Tests ----

async function testValidateProgram() {
  console.log("\n--- Validate Program Tests ---");
  const registry = new DomainRegistry();
  const info = registry.getDomainInfo("set-theory")!;

  const validResult = await validateProgram({
    domain: info.domainContent,
    style: info.styles.venn.content,
    substance: `Set A, B\nSubset(B, A)\nAutoLabel All`,
  });
  assert(validResult.valid === true, "Valid program passes validation");
  assert(validResult.errors.length === 0, "Valid program has no errors");

  const invalidResult = await validateProgram({
    domain: info.domainContent,
    style: info.styles.venn.content,
    substance: `Foo bar baz this is not valid`,
  });
  assert(invalidResult.valid === false, "Invalid substance fails validation");
  assert(invalidResult.errors.length > 0, `Invalid substance has ${invalidResult.errors.length} error(s)`);
}

// ---- List Functions Tests ----

async function testListFunctions() {
  console.log("\n--- List Functions Tests ---");

  const constrEntries = Object.values(constrDict);
  assert(constrEntries.length > 0, `constrDict has ${constrEntries.length} entries`);

  const objEntries = Object.values(objDict);
  assert(objEntries.length > 0, `objDict has ${objEntries.length} entries`);

  const compEntries = Object.values(compDict);
  assert(compEntries.length > 100, `compDict has ${compEntries.length} entries (expecting 400+)`);

  const disjoint = (constrDict as any).disjoint;
  assert(disjoint !== undefined, "constrDict has 'disjoint' entry");
  assert(disjoint.name === "disjoint", "disjoint entry has correct name");
  assert(Array.isArray(disjoint.params), "disjoint entry has params array");

  const equal = (constrDict as any).equal;
  assert(equal !== undefined, "constrDict has 'equal' entry");
  assert(Array.isArray(equal.params), "equal has params");

  const near = (objDict as any).near;
  assert(near !== undefined, "objDict has 'near' entry");
}

// ---- Shape Catalog Tests ----

async function testShapeCatalog() {
  console.log("\n--- Shape Catalog Tests ---");

  const allTypes = getAllShapeTypes();
  assert(allTypes.length === 11, `Shape catalog has ${allTypes.length} types (expected 11)`);
  assert(allTypes.includes("Circle"), "Includes Circle");
  assert(allTypes.includes("Polygon"), "Includes Polygon");
  assert(allTypes.includes("Path"), "Includes Path");
  assert(allTypes.includes("Line"), "Includes Line");
  assert(allTypes.includes("Text"), "Includes Text");

  const circle = getShapeInfo("Circle");
  assert(circle !== undefined, "Circle shape info found");
  assert(circle!.shapeType === "Circle", "Circle has correct shapeType");
  const circleProps = circle!.properties.map((p) => p.name);
  assert(circleProps.includes("r"), "Circle has 'r' property");
  assert(circleProps.includes("center"), "Circle has 'center' property");
  assert(circleProps.includes("fillColor"), "Circle has 'fillColor' property");

  const polygon = getShapeInfo("Polygon");
  assert(polygon !== undefined, "Polygon shape info found");
  const polyProps = polygon!.properties.map((p) => p.name);
  assert(polyProps.includes("points"), "Polygon has 'points' property");

  const path = getShapeInfo("Path");
  assert(path !== undefined, "Path shape info found");
  const pathProps = path!.properties.map((p) => p.name);
  assert(pathProps.includes("d"), "Path has 'd' property");
  assert(pathProps.includes("endArrowhead"), "Path has 'endArrowhead' property");

  assert(getShapeInfo("nonexistent") === undefined, "Unknown shape returns undefined");
  assert(getShapeInfo("circle") !== undefined, "Case-insensitive lookup works");
}

// ---- Render Cache Tests ----

async function testRenderCache() {
  console.log("\n--- Render Cache Tests ---");

  const testCacheDir = join(process.cwd(), ".cache", "test-renders");
  if (existsSync(testCacheDir)) rmSync(testCacheDir, { recursive: true });

  const cache = new RenderCache(testCacheDir);

  assert(cache.has("d", "s", "sub", "v1") === false, "Empty cache reports miss");
  assert(cache.get("d", "s", "sub", "v1") === null, "Empty cache get returns null");

  cache.put("d", "s", "sub", "v1", "<svg>test</svg>");
  assert(cache.has("d", "s", "sub", "v1") === true, "After put, cache reports hit");
  assert(cache.get("d", "s", "sub", "v1") === "<svg>test</svg>", "Cache returns stored SVG");

  assert(cache.has("d", "s", "sub", "v2") === false, "Different variation is a miss");

  const files = cache.listCachedFiles();
  assert(files.length === 1, `Cache has ${files.length} file(s)`);

  // Cleanup
  rmSync(testCacheDir, { recursive: true });
}

// ---- Main ----

async function main() {
  console.log("Penrose MCP -- Tool Unit Tests\n");

  const tests = [
    testRegistryTags,
    testRenderDiagnostics,
    testValidateProgram,
    testListFunctions,
    testShapeCatalog,
    testRenderCache,
  ];

  for (const test of tests) {
    try {
      await test();
    } catch (err) {
      console.error(`${test.name} threw:`, err);
      failed++;
    }
  }

  console.log(`\n--- Results: ${passed} passed, ${failed} failed ---`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
