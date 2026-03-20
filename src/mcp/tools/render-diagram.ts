import { z } from "zod";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";
import { renderDiagram } from "../../core/renderer.js";
import { RenderCache } from "../../core/render-cache.js";
import { centerSvgToCroppedViewBox } from "../../core/svg-viewbox.js";
import { generateHints } from "../../core/diagnostic-hints.js";

export const renderDiagramSchema = {
  domainName: z
    .string()
    .optional()
    .describe("Name of a bundled domain (e.g. 'set-theory', 'graphs'). Use list_domains to see available options."),
  styleName: z
    .string()
    .optional()
    .describe("Name of a style within the domain (e.g. 'venn', 'directed'). Use get_domain_info to see available styles."),
  substance: z
    .string()
    .describe("The Substance program text describing the diagram objects and relationships."),
  inlineDomain: z
    .string()
    .optional()
    .describe("Raw domain program text. Use this instead of domainName for custom domains."),
  inlineStyle: z
    .string()
    .optional()
    .describe("Raw style program text. Use this instead of styleName for custom styles."),
  variation: z
    .string()
    .optional()
    .describe("Random seed for layout variation. Change this to get different arrangements of the same diagram."),
  centerViewport: z
    .boolean()
    .optional()
    .describe(
      "If true, rewrites SVG root viewBox from Penrose croppedViewBox metadata so the rendered content appears centered in viewers.",
    ),
  outputPath: z
    .string()
    .optional()
    .describe(
      "If provided, writes the SVG to this file path and returns only diagnostics (not the SVG text). Keeps responses small.",
    ),
};

export function registerRenderDiagram(server: McpServer, registry: DomainRegistry, cache?: RenderCache) {
  server.tool(
    "render_diagram",
    "Compile and render a Penrose diagram to SVG. Provide either a domainName+styleName (for bundled domains) or inlineDomain+inlineStyle (for custom definitions), plus a substance program. Before writing a custom style, use search_examples to review 2-3 similar diagrams and study their constraint patterns. Use validate_program to catch errors before rendering.",
    renderDiagramSchema,
    async (args) => {
      let domainText: string;
      let styleText: string;

      if (args.inlineDomain && args.inlineStyle) {
        domainText = args.inlineDomain;
        styleText = args.inlineStyle;
      } else if (args.domainName) {
        const info = registry.getDomainInfo(args.domainName);
        if (!info) {
          return {
            isError: true,
            content: [{
              type: "text" as const,
              text: `Domain "${args.domainName}" not found. Available domains: ${registry.listDomains().map((d) => d.name).join(", ")}`,
            }],
          };
        }
        domainText = info.domainContent;

        const sName = args.styleName ?? Object.keys(info.styles)[0];
        const styleEntry = info.styles[sName];
        if (!styleEntry) {
          return {
            isError: true,
            content: [{
              type: "text" as const,
              text: `Style "${sName}" not found in domain "${args.domainName}". Available: ${Object.keys(info.styles).join(", ")}`,
            }],
          };
        }
        styleText = styleEntry.content;
      } else {
        return {
          isError: true,
          content: [{
            type: "text" as const,
            text: "Provide either domainName (with optional styleName) or both inlineDomain and inlineStyle.",
          }],
        };
      }

      try {
        const variation = args.variation ?? String(Date.now());

        if (cache) {
          const cached = cache.get(domainText, styleText, args.substance, variation);
          if (cached) {
            const centeredCached = args.centerViewport
              ? centerSvgToCroppedViewBox(cached).svg
              : cached;

            if (args.outputPath) {
              const outPath = resolve(args.outputPath);
              await writeFile(outPath, centeredCached, "utf-8");
              return {
                content: [{
                  type: "text" as const,
                  text: `SVG written to ${outPath} (from cache)\nVariation seed: ${variation}`,
                }],
              };
            }

            return {
              content: [
                { type: "text" as const, text: centeredCached },
                {
                  type: "text" as const,
                  text: `\n\n---\n**Served from cache.**\nVariation seed: ${variation}\nTo get a different layout, change the variation parameter.`,
                },
              ],
            };
          }
        }

        const result = await renderDiagram({
          domain: domainText,
          style: styleText,
          substance: args.substance,
          variation,
        });

        if (cache) {
          cache.put(domainText, styleText, args.substance, result.variation, result.svg);
        }

        const centered = args.centerViewport
          ? centerSvgToCroppedViewBox(result.svg)
          : { svg: result.svg, changed: false as const };
        const svgOut = centered.svg;

        const d = result.diagnostics;
        const hotConstraints = d.constraintEnergies.filter((c) => c.energy > 1.0);
        const hotObjectives = d.objectiveEnergies.filter((o) => o.energy > 100);

        let diagSummary = `\n\n---\n**Diagnostics**\n`;
        diagSummary += `- Optimizer: ${d.optimizerStatus}\n`;
        diagSummary += `- Total energy: ${d.totalEnergy.toFixed(4)}\n`;
        diagSummary += `- Constraints: ${d.constraintEnergies.length} total`;
        if (hotConstraints.length > 0) {
          diagSummary += `, **${hotConstraints.length} unsatisfied** (energy > 1.0):\n`;
          for (const c of hotConstraints) {
            diagSummary += `  - ${c.name}: ${c.energy.toFixed(4)}\n`;
          }
        } else {
          diagSummary += `, all satisfied\n`;
        }
        diagSummary += `- Objectives: ${d.objectiveEnergies.length} total`;
        if (hotObjectives.length > 0) {
          diagSummary += `, ${hotObjectives.length} with high energy:\n`;
          for (const o of hotObjectives) {
            diagSummary += `  - ${o.name}: ${o.energy.toFixed(4)}\n`;
          }
        } else {
          diagSummary += `, all low energy\n`;
        }
        if (d.warnings.length > 0) {
          diagSummary += `- Warnings:\n`;
          for (const w of d.warnings) {
            diagSummary += `  - ${w}\n`;
          }
        }
        const hints = generateHints(d);
        if (hints.length > 0) {
          diagSummary += `\n**Hints:**\n`;
          for (const hint of hints) {
            const icon = hint.severity === "warning" ? "!" : hint.severity === "suggestion" ? ">" : "-";
            diagSummary += `  ${icon} [${hint.severity}] ${hint.message}\n`;
          }
        }
        diagSummary += `\nVariation seed: ${result.variation}\nTo get a different layout, change the variation parameter.`;
        if (args.centerViewport) {
          diagSummary += `\nCentered viewport: ${centered.changed ? "yes" : "no (no croppedViewBox found)"}`;
        }

        if (args.outputPath) {
          const outPath = resolve(args.outputPath);
          await writeFile(outPath, svgOut, "utf-8");
          return {
            content: [{
              type: "text" as const,
              text: `SVG written to ${outPath}\n${diagSummary}`,
            }],
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: svgOut,
            },
            {
              type: "text" as const,
              text: diagSummary,
            },
          ],
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text" as const, text: msg }],
        };
      }
    },
  );
}
