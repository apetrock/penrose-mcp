import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { constrDict, objDict, compDict } from "@penrose/core";

type ValueShapeT =
  | { tag: "ValueT"; type: string }
  | { tag: "ShapeT"; type: string }
  | { tag: "UnionT"; types: ValueShapeT[] };

interface FnParam {
  name: string;
  description?: string;
  type: ValueShapeT;
  default?: unknown;
}

interface DictEntry {
  name: string;
  description?: string;
  params: FnParam[];
  returns?: ValueShapeT;
}

function formatType(t: ValueShapeT): string {
  if (t.tag === "ValueT") return t.type;
  if (t.tag === "ShapeT") return t.type === "AnyShape" ? "Shape" : t.type;
  if (t.tag === "UnionT") return t.types.map(formatType).join(" | ");
  return "unknown";
}

function formatEntry(entry: DictEntry, category: string): string {
  const params = entry.params
    .map((p) => {
      let s = `${p.name}: ${formatType(p.type)}`;
      if (p.default !== undefined) s += ` = ${JSON.stringify(p.default)}`;
      return s;
    })
    .join(", ");

  const ret =
    "returns" in entry && entry.returns
      ? ` -> ${formatType(entry.returns)}`
      : "";

  let line = `### ${entry.name}(${params})${ret}\n`;
  line += `**Category**: ${category}\n`;
  if (entry.description) {
    line += `${entry.description}\n`;
  }
  if (entry.params.length > 0) {
    const paramDescs = entry.params.filter((p) => p.description);
    if (paramDescs.length > 0) {
      line += `**Parameters**:\n`;
      for (const p of paramDescs) {
        line += `- \`${p.name}\` (${formatType(p.type)}): ${p.description}\n`;
      }
    }
  }
  return line;
}

function matchesSearch(entry: DictEntry, search: string): boolean {
  const lower = search.toLowerCase();
  if (entry.name.toLowerCase().includes(lower)) return true;
  if (entry.description?.toLowerCase().includes(lower)) return true;
  return entry.params.some((p) => p.name.toLowerCase().includes(lower));
}

export const listFunctionsSchema = {
  category: z
    .enum(["constraint", "objective", "computation", "all"])
    .describe(
      "Which category of functions to list. 'constraint' = ensure functions, 'objective' = encourage functions, 'computation' = computation functions, 'all' = everything.",
    ),
  search: z
    .string()
    .optional()
    .describe(
      "Optional search filter. Only returns functions whose name, description, or parameter names match this string.",
    ),
};

export function registerListFunctions(server: McpServer) {
  server.tool(
    "list_functions",
    "List available Penrose functions by category. Constraints are used with 'ensure', objectives with 'encourage', and computations are general-purpose functions usable in style programs. Use the search parameter to filter the large computation catalog.",
    listFunctionsSchema,
    async (args) => {
      const entries: string[] = [];
      const dicts: Array<{
        dict: Record<string, DictEntry>;
        category: string;
      }> = [];

      if (args.category === "constraint" || args.category === "all") {
        dicts.push({
          dict: constrDict as unknown as Record<string, DictEntry>,
          category: "constraint (ensure)",
        });
      }
      if (args.category === "objective" || args.category === "all") {
        dicts.push({
          dict: objDict as unknown as Record<string, DictEntry>,
          category: "objective (encourage)",
        });
      }
      if (args.category === "computation" || args.category === "all") {
        dicts.push({
          dict: compDict as unknown as Record<string, DictEntry>,
          category: "computation",
        });
      }

      for (const { dict, category } of dicts) {
        for (const entry of Object.values(dict)) {
          if (args.search && !matchesSearch(entry, args.search)) continue;
          entries.push(formatEntry(entry, category));
        }
      }

      if (entries.length === 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: args.search
                ? `No functions found matching "${args.search}" in category "${args.category}".`
                : `No functions found in category "${args.category}".`,
            },
          ],
        };
      }

      const header = `# Penrose Functions (${args.category})\n\nFound ${entries.length} functions${args.search ? ` matching "${args.search}"` : ""}.\n\n`;

      return {
        content: [
          {
            type: "text" as const,
            text: header + entries.join("\n---\n\n"),
          },
        ],
      };
    },
  );
}
