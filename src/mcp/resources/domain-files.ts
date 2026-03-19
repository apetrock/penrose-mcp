import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DomainRegistry } from "../../core/registry.js";

export function registerDomainResources(server: McpServer, registry: DomainRegistry) {
  const resources = registry.getAllResourceUris();

  for (const res of resources) {
    server.resource(
      res.name,
      res.uri,
      { description: res.description, mimeType: res.mimeType },
      async () => {
        const content = registry.resolveResourceUri(res.uri);
        if (!content) {
          throw new Error(`Resource not found: ${res.uri}`);
        }
        return {
          contents: [
            {
              uri: res.uri,
              mimeType: res.mimeType,
              text: content,
            },
          ],
        };
      },
    );
  }
}
