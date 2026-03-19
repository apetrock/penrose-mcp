import {
  compile,
  optimize,
  toSVG,
  showError,
  evalEnergy,
  evalFns,
  isOptimized,
  prettyPrintFn,
} from "@penrose/core";
import type { PenroseState } from "@penrose/core";
import { JSDOM } from "jsdom";
import type {
  DiagramRequest,
  DiagramResult,
  DiagramDiagnostics,
} from "./types.js";

const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
const globalWindow = dom.window;

// Penrose's toSVG needs DOM globals for SVG element creation
if (typeof globalThis.document === "undefined") {
  const globals: Record<string, unknown> = {
    document: globalWindow.document,
    window: globalWindow,
    DOMParser: globalWindow.DOMParser,
    XMLSerializer: globalWindow.XMLSerializer,
    SVGElement: globalWindow.SVGElement,
    HTMLElement: globalWindow.HTMLElement,
    Element: globalWindow.Element,
    navigator: globalWindow.navigator,
  };
  for (const [key, value] of Object.entries(globals)) {
    try {
      Object.defineProperty(globalThis, key, {
        value,
        writable: true,
        configurable: true,
      });
    } catch {
      // Some properties (e.g. navigator) may be non-configurable in certain Node versions
    }
  }
}

function extractDiagnostics(state: PenroseState): DiagramDiagnostics {
  const totalEnergy = evalEnergy(state);
  const { constrEngs, objEngs } = evalFns(state);

  const constraintEnergies = state.constrFns.map((fn, i) => ({
    name: prettyPrintFn(fn),
    energy: constrEngs[i] ?? 0,
  }));

  const objectiveEnergies = state.objFns.map((fn, i) => ({
    name: prettyPrintFn(fn),
    energy: objEngs[i] ?? 0,
  }));

  const warnings = state.warnings.map((w) => showError(w));

  return {
    optimizerStatus: state.params.optStatus,
    totalEnergy,
    constraintEnergies,
    objectiveEnergies,
    warnings,
  };
}

export async function renderDiagram(
  request: DiagramRequest,
): Promise<DiagramResult> {
  const variation = request.variation ?? String(Date.now());

  const trio = {
    domain: request.domain,
    substance: request.substance,
    style: request.style,
    variation,
  };

  const compiled = await compile(trio);
  if (compiled.isErr()) {
    const msg = showError(compiled.error);
    throw new Error(`Penrose compilation failed:\n${msg}`);
  }

  const optimized = optimize(compiled.value);
  if (optimized.isErr()) {
    const msg = showError(optimized.error);
    throw new Error(`Penrose optimization failed:\n${msg}`);
  }

  const state = optimized.value;
  const diagnostics = extractDiagnostics(state);

  const pathResolver = async () => undefined;
  const svgElement = await toSVG(state, pathResolver, "");
  const svg = svgElement.outerHTML;

  return {
    svg,
    variation,
    diagnostics,
    trio: {
      domain: request.domain,
      style: request.style,
      substance: request.substance,
    },
  };
}

/**
 * Validate a Penrose trio without optimizing -- sub-second syntax/type checking.
 */
export async function validateProgram(request: DiagramRequest): Promise<{
  valid: boolean;
  errors: string[];
  warnings: string[];
}> {
  const variation = request.variation ?? "validation";

  const trio = {
    domain: request.domain,
    substance: request.substance,
    style: request.style,
    variation,
  };

  const compiled = await compile(trio);
  if (compiled.isErr()) {
    return {
      valid: false,
      errors: [showError(compiled.error)],
      warnings: [],
    };
  }

  const warnings = compiled.value.warnings.map((w) => showError(w));
  return { valid: true, errors: [], warnings };
}

/**
 * Render from raw domain/style/substance text.
 * This is the lowest-level render call.
 */
export async function renderRaw(
  domain: string,
  style: string,
  substance: string,
  variation?: string,
): Promise<DiagramResult> {
  return renderDiagram({ domain, style, substance, variation });
}
