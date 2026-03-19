/**
 * MCP protocol integration tests.
 * Spawns the MCP server as a child process and communicates via JSON-RPC over stdio.
 */

import { spawn, ChildProcess } from "node:child_process";
import { resolve } from "node:path";

let passed = 0;
let failed = 0;
let requestId = 1;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  FAIL: ${msg}`);
    failed++;
  }
}

class McpClient {
  private proc: ChildProcess;
  private buffer = "";
  private pending = new Map<
    number,
    { resolve: (v: any) => void; reject: (e: Error) => void }
  >();

  constructor() {
    this.proc = spawn("npx", ["tsx", "src/mcp/server.ts"], {
      cwd: resolve("."),
      env: { ...process.env, PENROSE_DOMAINS_DIR: "./domains" },
      stdio: ["pipe", "pipe", "pipe"],
      shell: true,
    });

    this.proc.stdout!.on("data", (chunk: Buffer) => {
      this.buffer += chunk.toString();
      this.processBuffer();
    });

    this.proc.stderr!.on("data", (chunk: Buffer) => {
      // MCP server logs to stderr, ignore
    });
  }

  private processBuffer() {
    while (true) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;

      const header = this.buffer.slice(0, headerEnd);
      const match = header.match(/Content-Length:\s*(\d+)/i);
      if (!match) {
        this.buffer = this.buffer.slice(headerEnd + 4);
        continue;
      }

      const contentLength = parseInt(match[1], 10);
      const bodyStart = headerEnd + 4;
      if (this.buffer.length < bodyStart + contentLength) return;

      const body = this.buffer.slice(bodyStart, bodyStart + contentLength);
      this.buffer = this.buffer.slice(bodyStart + contentLength);

      try {
        const msg = JSON.parse(body);
        if ("id" in msg && this.pending.has(msg.id)) {
          const { resolve } = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          resolve(msg);
        }
      } catch {
        // Ignore malformed messages
      }
    }
  }

  async send(method: string, params?: any): Promise<any> {
    const id = requestId++;
    const message = {
      jsonrpc: "2.0",
      id,
      method,
      params: params ?? {},
    };
    const body = JSON.stringify(message);
    const header = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n`;

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin!.write(header + body);

      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Timeout waiting for response to ${method}`));
        }
      }, 30000);
    });
  }

  async initialize(): Promise<any> {
    return this.send("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-client", version: "0.1.0" },
    });
  }

  async listTools(): Promise<any> {
    return this.send("tools/list", {});
  }

  async callTool(name: string, args: any): Promise<any> {
    return this.send("tools/call", { name, arguments: args });
  }

  async listResources(): Promise<any> {
    return this.send("resources/list", {});
  }

  async listPrompts(): Promise<any> {
    return this.send("prompts/list", {});
  }

  kill() {
    this.proc.kill();
  }
}

async function testProtocol() {
  console.log("\n--- MCP Protocol Integration Tests ---");

  const client = new McpClient();

  try {
    // Initialize
    console.log("\n  Initializing...");
    const initResult = await client.initialize();
    assert(initResult.result !== undefined, "Server responds to initialize");
    assert(
      initResult.result.serverInfo?.name === "penrose-mcp",
      `Server name: ${initResult.result.serverInfo?.name}`,
    );

    // List tools
    console.log("\n  Listing tools...");
    const toolsResult = await client.listTools();
    const tools = toolsResult.result?.tools ?? [];
    const toolNames = tools.map((t: any) => t.name).sort();
    console.log(`    Found tools: ${toolNames.join(", ")}`);

    assert(toolNames.includes("render_diagram"), "Has render_diagram tool");
    assert(toolNames.includes("list_domains"), "Has list_domains tool");
    assert(toolNames.includes("get_domain_info"), "Has get_domain_info tool");
    assert(toolNames.includes("list_functions"), "Has list_functions tool");
    assert(toolNames.includes("validate_program"), "Has validate_program tool");
    assert(toolNames.includes("describe_shape"), "Has describe_shape tool");
    assert(toolNames.includes("search_examples"), "Has search_examples tool");

    // Call list_domains
    console.log("\n  Calling list_domains...");
    const domainsResult = await client.callTool("list_domains", {});
    const domainsText = domainsResult.result?.content?.[0]?.text ?? "";
    assert(domainsText.includes("set-theory"), "list_domains includes set-theory");
    assert(domainsText.includes("graphs"), "list_domains includes graphs");

    // Call list_functions
    console.log("\n  Calling list_functions...");
    const fnResult = await client.callTool("list_functions", {
      category: "constraint",
    });
    const fnText = fnResult.result?.content?.[0]?.text ?? "";
    assert(fnText.includes("disjoint"), "list_functions constraint includes disjoint");
    assert(fnText.includes("equal"), "list_functions constraint includes equal");

    // Call list_functions with search
    const searchResult = await client.callTool("list_functions", {
      category: "computation",
      search: "norm",
    });
    const searchText = searchResult.result?.content?.[0]?.text ?? "";
    assert(searchText.includes("norm"), "list_functions search for 'norm' returns results");

    // Call describe_shape (list all)
    console.log("\n  Calling describe_shape...");
    const shapesResult = await client.callTool("describe_shape", {});
    const shapesText = shapesResult.result?.content?.[0]?.text ?? "";
    assert(shapesText.includes("Circle"), "describe_shape lists Circle");
    assert(shapesText.includes("Polygon"), "describe_shape lists Polygon");

    // Call describe_shape (specific)
    const circleResult = await client.callTool("describe_shape", {
      shapeType: "Circle",
    });
    const circleText = circleResult.result?.content?.[0]?.text ?? "";
    assert(circleText.includes("r"), "describe_shape Circle includes 'r' property");
    assert(circleText.includes("center"), "describe_shape Circle includes 'center'");

    // Call validate_program (valid)
    console.log("\n  Calling validate_program...");
    const validResult = await client.callTool("validate_program", {
      domainName: "set-theory",
      styleName: "venn",
      substance: "Set A, B\nSubset(B, A)\nAutoLabel All",
    });
    const validText = validResult.result?.content?.[0]?.text ?? "";
    assert(
      validText.includes("passed") || validText.includes("no errors"),
      "validate_program accepts valid program",
    );

    // Call validate_program (invalid)
    const invalidResult = await client.callTool("validate_program", {
      domainName: "set-theory",
      styleName: "venn",
      substance: "InvalidType Foo",
    });
    assert(
      invalidResult.result?.isError === true,
      "validate_program rejects invalid program",
    );

    // Call search_examples (list_tags mode)
    console.log("\n  Calling search_examples...");
    const tagsResult = await client.callTool("search_examples", {
      list_tags: true,
    });
    const tagsText = tagsResult.result?.content?.[0]?.text ?? "";
    assert(tagsText.includes("techniques"), "search_examples list_tags includes techniques");

    // Call search_examples (tag search)
    const searchExResult = await client.callTool("search_examples", {
      tags: ["constraints"],
    });
    const searchExText = searchExResult.result?.content?.[0]?.text ?? "";
    assert(searchExText.includes("Search Results"), "search_examples tag search returns results");

    // List resources
    console.log("\n  Listing resources...");
    const resourcesResult = await client.listResources();
    const resources = resourcesResult.result?.resources ?? [];
    assert(resources.length > 0, `Found ${resources.length} resources`);
    const hasSetTheory = resources.some(
      (r: any) => r.uri?.includes("set-theory"),
    );
    assert(hasSetTheory, "Resources include set-theory files");

    // List prompts
    console.log("\n  Listing prompts...");
    const promptsResult = await client.listPrompts();
    const prompts = promptsResult.result?.prompts ?? [];
    const promptNames = prompts.map((p: any) => p.name);
    assert(
      promptNames.includes("penrose_usage_guide"),
      "Has penrose_usage_guide prompt",
    );
  } finally {
    client.kill();
  }
}

async function main() {
  console.log("Penrose MCP -- Protocol Integration Tests\n");

  try {
    await testProtocol();
  } catch (err) {
    console.error("Protocol test threw:", err);
    failed++;
  }

  console.log(`\n--- Results: ${passed} passed, ${failed} failed ---`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
