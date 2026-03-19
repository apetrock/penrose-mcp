import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";
import { validateProgram } from "../../core/renderer.js";

export const validateProgramSchema = {
  domainName: z
    .string()
    .optional()
    .describe("Name of a bundled domain. Use list_domains to see options."),
  styleName: z
    .string()
    .optional()
    .describe("Name of a style within the domain."),
  substance: z
    .string()
    .describe("The Substance program text to validate."),
  inlineDomain: z
    .string()
    .optional()
    .describe("Raw domain program text (instead of domainName)."),
  inlineStyle: z
    .string()
    .optional()
    .describe("Raw style program text (instead of styleName)."),
};

export function registerValidateProgram(
  server: McpServer,
  registry: DomainRegistry,
) {
  server.tool(
    "validate_program",
    "Check a Penrose domain+substance+style triple for errors WITHOUT rendering (sub-second). Use this before render_diagram to catch typos and type errors quickly.",
    validateProgramSchema,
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
            content: [
              {
                type: "text" as const,
                text: `Domain "${args.domainName}" not found. Available: ${registry.listDomains().map((d) => d.name).join(", ")}`,
              },
            ],
          };
        }
        domainText = info.domainContent;
        const sName = args.styleName ?? Object.keys(info.styles)[0];
        const styleEntry = info.styles[sName];
        if (!styleEntry) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `Style "${sName}" not found in domain "${args.domainName}". Available: ${Object.keys(info.styles).join(", ")}`,
              },
            ],
          };
        }
        styleText = styleEntry.content;
      } else {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: "Provide either domainName (with optional styleName) or both inlineDomain and inlineStyle.",
            },
          ],
        };
      }

      try {
        const result = await validateProgram({
          domain: domainText,
          style: styleText,
          substance: args.substance,
        });

        if (result.valid) {
          let msg = "Validation passed -- no errors found.";
          if (result.warnings.length > 0) {
            msg += `\n\n**Warnings** (${result.warnings.length}):\n`;
            for (const w of result.warnings) {
              msg += `- ${w}\n`;
            }
          }
          return {
            content: [{ type: "text" as const, text: msg }],
          };
        } else {
          let msg = `**Validation failed** with ${result.errors.length} error(s):\n\n`;
          for (const e of result.errors) {
            msg += `${e}\n\n`;
          }
          return {
            isError: true,
            content: [{ type: "text" as const, text: msg }],
          };
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text" as const, text: `Validation error: ${msg}` }],
        };
      }
    },
  );
}
