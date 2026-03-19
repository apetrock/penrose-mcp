import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";

export const searchExamplesSchema = {
  query: z
    .string()
    .optional()
    .describe(
      "Free-text search query. Matches against example names, descriptions, and all tags.",
    ),
  tags: z
    .array(z.string())
    .optional()
    .describe(
      "Tag strings to filter by. Returns examples that match any of these tags. Use list_tags mode to discover available tags.",
    ),
  category: z
    .enum([
      "techniques",
      "domains",
      "adjacent_domains",
      "visual_patterns",
      "complexity",
      "use_cases",
      "key_constraints",
    ])
    .optional()
    .describe("Filter to examples that have tags in this specific category."),
  list_tags: z
    .boolean()
    .optional()
    .describe(
      "If true, ignores other parameters and returns all available tags grouped by category. Use this to discover what's searchable.",
    ),
};

export function registerSearchExamples(
  server: McpServer,
  registry: DomainRegistry,
) {
  server.tool(
    "search_examples",
    "Search the example library by tags, free-text query, or both. Set list_tags=true to discover all available tags first. Use this to find relevant examples before building a diagram.",
    searchExamplesSchema,
    async (args) => {
      if (args.list_tags) {
        const allTags = registry.getAllTags();
        if (Object.keys(allTags).length === 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: "No tags found. Examples may not be tagged yet.",
              },
            ],
          };
        }

        let text = "# Available Tags\n\n";
        for (const [category, tags] of Object.entries(allTags)) {
          text += `## ${category}\n`;
          text += tags.map((t) => `- ${t}`).join("\n") + "\n\n";
        }
        return {
          content: [{ type: "text" as const, text }],
        };
      }

      const results = registry.searchExamples(
        args.query,
        args.tags,
        args.category as any,
      );

      if (results.length === 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: "No examples matched your query. Try list_tags=true to see available tags, or broaden your search.",
            },
          ],
        };
      }

      let text = `# Search Results (${results.length} examples)\n\n`;
      for (const r of results) {
        text += `## ${r.name}\n`;
        text += `${r.description}\n`;
        text += `**Styles**: ${r.styles.join(", ")}\n`;
        if (Object.keys(r.tags).length > 0) {
          text += `**Tags**: `;
          const tagParts: string[] = [];
          for (const [cat, val] of Object.entries(r.tags)) {
            if (Array.isArray(val)) {
              tagParts.push(`${cat}: [${val.join(", ")}]`);
            } else {
              tagParts.push(`${cat}: ${val}`);
            }
          }
          text += tagParts.join(" | ") + "\n";
        }
        text += `\nUse \`get_domain_info("${r.name}")\` to see full domain/style/substance content.\n\n---\n\n`;
      }

      return {
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
