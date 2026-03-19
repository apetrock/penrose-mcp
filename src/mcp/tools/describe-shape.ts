import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  getShapeInfo,
  getAllShapeTypes,
  SHAPE_CATALOG,
} from "../../core/shape-catalog.js";

export const describeShapeSchema = {
  shapeType: z
    .string()
    .optional()
    .describe(
      "Shape type to describe (e.g. 'Circle', 'Polygon', 'Path'). Omit to list all available shape types with summaries.",
    ),
};

export function registerDescribeShape(server: McpServer) {
  server.tool(
    "describe_shape",
    "Describe a Penrose shape type and its settable properties. Omit shapeType to see all available shapes. Use this to discover what properties you can set on shapes in style programs.",
    describeShapeSchema,
    async (args) => {
      if (!args.shapeType) {
        let text = "# Available Penrose Shape Types\n\n";
        for (const shape of SHAPE_CATALOG) {
          text += `- **${shape.shapeType}**: ${shape.description} (${shape.properties.length} properties)\n`;
        }
        text += `\nCall describe_shape with a specific shapeType for full property details.`;
        return {
          content: [{ type: "text" as const, text }],
        };
      }

      const info = getShapeInfo(args.shapeType);
      if (!info) {
        const available = getAllShapeTypes().join(", ");
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Shape type "${args.shapeType}" not found. Available types: ${available}`,
            },
          ],
        };
      }

      let text = `# ${info.shapeType}\n\n${info.description}\n\n`;
      text += `| Property | Type | Description |\n|---|---|---|\n`;
      for (const prop of info.properties) {
        text += `| ${prop.name} | ${prop.type} | ${prop.description} |\n`;
      }

      return {
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
