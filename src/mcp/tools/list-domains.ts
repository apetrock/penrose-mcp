import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";

export function registerListDomains(server: McpServer, registry: DomainRegistry) {
  server.tool(
    "list_domains",
    "List all available Penrose diagram domains with their descriptions and available styles. Call this first to discover what kinds of diagrams can be rendered.",
    {},
    async () => {
      const domains = registry.listDomains();

      if (domains.length === 0) {
        return {
          content: [{ type: "text" as const, text: "No domains available." }],
        };
      }

      const text = domains
        .map(
          (d) =>
            `**${d.name}**\n  ${d.description}\n  Styles: ${d.styles.join(", ")}`,
        )
        .join("\n\n");

      return {
        content: [{ type: "text" as const, text: text }],
      };
    },
  );
}
