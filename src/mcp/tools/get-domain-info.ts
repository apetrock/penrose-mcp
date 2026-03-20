import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";

export function registerGetDomainInfo(server: McpServer, registry: DomainRegistry) {
  server.tool(
    "get_domain_info",
    "Get detailed information about a specific domain including its type definitions, available styles with full source code, and example substance programs. Returns full source code for domain, styles, and examples — use this to study constraint patterns in working styles.",
    {
      domainName: z.string().describe("The domain name (e.g. 'set-theory', 'graphs', 'linear-algebra', 'euclidean-geometry')"),
    },
    async ({ domainName }) => {
      const info = registry.getDomainInfo(domainName);

      if (!info) {
        return {
          isError: true,
          content: [{
            type: "text" as const,
            text: `Domain "${domainName}" not found. Available: ${registry.listDomains().map((d) => d.name).join(", ")}`,
          }],
        };
      }

      const sections: string[] = [];

      sections.push(`# Domain: ${info.name}\n\n${info.description}`);

      sections.push(`## Domain Definition\n\nThese are the types and predicates available:\n\n\`\`\`\n${info.domainContent}\`\`\``);

      for (const [styleName, style] of Object.entries(info.styles)) {
        sections.push(`## Style: ${styleName}\n\n${style.description}\n\n\`\`\`\n${style.content}\`\`\``);
      }

      for (const example of info.examples) {
        let exHeader = `## Example: ${example.file}`;
        if (example.description) {
          exHeader += `\n\n${example.description}`;
        }
        if (example.recommendedStyle) {
          exHeader += `\n**Recommended style**: ${example.recommendedStyle}`;
        }
        sections.push(`${exHeader}\n\n\`\`\`\n${example.content}\`\`\``);
      }

      return {
        content: [{ type: "text" as const, text: sections.join("\n\n") }],
      };
    },
  );
}
