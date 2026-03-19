#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DomainRegistry } from "../core/registry.js";
import { registerRenderDiagram } from "./tools/render-diagram.js";
import { registerListDomains } from "./tools/list-domains.js";
import { registerGetDomainInfo } from "./tools/get-domain-info.js";
import { registerListFunctions } from "./tools/list-functions.js";
import { registerValidateProgram } from "./tools/validate-program.js";
import { registerDescribeShape } from "./tools/describe-shape.js";
import { registerSearchExamples } from "./tools/search-examples.js";
import { registerCenterSvgViewbox } from "./tools/center-svg-viewbox.js";
import { registerDomainResources } from "./resources/domain-files.js";
import { RenderCache } from "../core/render-cache.js";

const USAGE_GUIDE = `# Penrose Diagram Generator -- Usage Guide

## Overview
This MCP server generates mathematical and structural diagrams using the Penrose engine.
Penrose uses three languages: Domain (types), Style (visuals), and Substance (instances).

## Workflow
1. Call \`list_domains\` to see available diagram domains
2. Call \`get_domain_info\` with a domain name to see its types, predicates, styles, and examples
3. Call \`render_diagram\` with the domain name, style name, and a substance program

## Writing Substance Programs
Substance programs declare typed objects and relationships. The syntax is straightforward:
- Declare objects: \`Set A, B, C\` or \`Node x, y\`
- State relationships: \`Subset(B, A)\` or \`Adjacent(x, y)\`
- Use \`AutoLabel All\` to auto-label objects with their variable names
- Lines are newline-separated

## Tips
- Change the \`variation\` parameter to get different layout arrangements
- Start with an example substance from get_domain_info, then modify it
- For custom diagram types, provide inlineDomain and inlineStyle instead of using bundled domains
`;

async function main() {
  const server = new McpServer({
    name: "penrose-mcp",
    version: "0.1.0",
  });

  const domainsDir = process.env.PENROSE_DOMAINS_DIR;
  const registry = new DomainRegistry(domainsDir);
  const cache = new RenderCache(process.env.PENROSE_CACHE_DIR);

  // Register tools
  registerRenderDiagram(server, registry, cache);
  registerListDomains(server, registry);
  registerGetDomainInfo(server, registry);
  registerListFunctions(server);
  registerValidateProgram(server, registry);
  registerDescribeShape(server);
  registerSearchExamples(server, registry);
  registerCenterSvgViewbox(server);

  // Register resources
  registerDomainResources(server, registry);

  // Register the usage guide as a prompt (accessible to any MCP client)
  server.prompt(
    "penrose_usage_guide",
    "Guide for generating Penrose diagrams: available domains, substance syntax, and workflow",
    async () => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: USAGE_GUIDE,
          },
        },
      ],
    }),
  );

  // Connect via stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("Penrose MCP server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
