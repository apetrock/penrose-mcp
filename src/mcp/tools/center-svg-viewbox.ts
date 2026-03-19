import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { centerSvgToCroppedViewBox } from "../../core/svg-viewbox.js";

export const centerSvgViewboxSchema = {
  svg: z
    .string()
    .describe(
      "Raw SVG string. If it contains Penrose <croppedViewBox>, this tool rewrites root viewBox to match it.",
    ),
};

export function registerCenterSvgViewbox(server: McpServer) {
  server.tool(
    "center_svg_viewbox",
    "Center an SVG in viewers by setting root viewBox from Penrose croppedViewBox metadata.",
    centerSvgViewboxSchema,
    async (args) => {
      const result = centerSvgToCroppedViewBox(args.svg);
      if (!result.changed) {
        return {
          content: [
            {
              type: "text" as const,
              text:
                result.croppedViewBox !== undefined
                  ? "No viewBox rewrite performed."
                  : "No <croppedViewBox> metadata found. Returning original SVG.",
            },
            {
              type: "text" as const,
              text: result.svg,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: `Applied centered viewBox: ${result.croppedViewBox}`,
          },
          {
            type: "text" as const,
            text: result.svg,
          },
        ],
      };
    },
  );
}

