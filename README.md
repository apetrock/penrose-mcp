# Penrose MCP

A diagram generation system built on [CMU's Penrose engine](https://penrose.cs.cmu.edu/), exposed as a CLI tool and [MCP](https://modelcontextprotocol.io/) server.

Penrose translates declarative descriptions of mathematical objects and relationships into beautiful SVG diagrams via constrained numerical optimization. This project wraps that engine so LLM agents (in Cursor, Claude Desktop, VS Code, etc.) and command-line users can generate diagrams without learning Penrose's three-language system directly.

## Quick Start

### Install

```bash
npm install
```

### CLI Usage

List available diagram domains:

```bash
npx tsx src/cli/penrose-render.ts list-domains
```

Get detailed info about a domain (types, predicates, styles, examples):

```bash
npx tsx src/cli/penrose-render.ts domain-info set-theory
```

Render a diagram:

```bash
npx tsx src/cli/penrose-render.ts render \
  -d set-theory \
  -s venn \
  -S "Set A, B, C
Subset(B, A)
Subset(C, A)
Disjoint(B, C)
AutoLabel All" \
  -o diagram.svg
```

Use a different variation seed for an alternative layout:

```bash
npx tsx src/cli/penrose-render.ts render \
  -d set-theory -s venn \
  -S "Set A, B
Subset(B, A)
AutoLabel All" \
  -v "seed42" -o diagram.svg
```

### MCP Server (for LLM agents)

Run the MCP server via stdio:

```bash
npx tsx src/mcp/server.ts
```

#### Cursor Configuration

Add to your Cursor MCP settings (`.cursor/mcp.json` or global settings):

```json
{
  "mcpServers": {
    "penrose": {
      "command": "npx",
      "args": ["tsx", "src/mcp/server.ts"],
      "cwd": "/path/to/penrose_mcp"
    }
  }
}
```

#### Claude Desktop Configuration

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "penrose": {
      "command": "npx",
      "args": ["tsx", "src/mcp/server.ts"],
      "cwd": "/path/to/penrose_mcp"
    }
  }
}
```

## Available Domains

| Domain | Description | Styles |
|--------|-------------|--------|
| `set-theory` | Sets with subset, disjoint, and intersection relationships | `venn` (Venn diagrams), `tree` (containment tree) |
| `linear-algebra` | Vector spaces, vectors, orthogonality | `vectors` (arrows from origin) |
| `graphs` | Nodes and edges with adjacency | `directed` (with arrows), `undirected` |
| `euclidean-geometry` | Points, segments, triangles, angles | `geometry` (classic construction style) |

## MCP Tools

When connected as an MCP server, these tools are available to the LLM:

| Tool | Description |
|------|-------------|
| `list_domains` | List all available diagram domains and their styles |
| `get_domain_info` | Get types, predicates, styles, and examples for a domain |
| `render_diagram` | Compile and render a Penrose diagram to SVG |

The server also exposes a `penrose_usage_guide` prompt that any MCP client can fetch for complete usage instructions.

## How It Works

Penrose uses three declarative languages:

1. **Domain** -- defines what types of objects exist and what relationships are possible
2. **Style** -- defines how objects are visually rendered (shapes, constraints, layout rules)
3. **Substance** -- declares specific object instances and their relationships (the per-diagram input)

The Domain + Style pair is a reusable library. The Substance is the only thing that changes per diagram. This project bundles several Domain + Style pairs and lets you generate diagrams by writing (or having an LLM write) Substance programs.

## Creating New Domains

To add a new diagram domain:

1. Create a directory under `domains/` with your domain name
2. Write a `.domain` file with type and predicate declarations
3. Write one or more `.style` files defining the visual mapping
4. Add example `.substance` files
5. Create a `meta.json` indexing the files

See existing domains for reference. The [Penrose documentation](https://penrose.cs.cmu.edu/docs/tutorial/welcome) has comprehensive guides for writing Domain and Style programs.

## Project Structure

```
src/
  core/
    renderer.ts    -- Penrose compile → optimize → toSVG pipeline
    registry.ts    -- Scans and indexes bundled domain+style pairs
    types.ts       -- Shared TypeScript interfaces
  cli/
    penrose-render.ts  -- CLI entry point
  mcp/
    server.ts          -- MCP server entry point
    tools/             -- MCP tool handlers
    resources/         -- MCP resource handlers
domains/               -- Bundled domain+style libraries
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for detailed technical design.

## Roadmap

- [ ] Docker container with HTTP transport for remote MCP access
- [ ] Session state for parametric diagram tweaking (warm-start re-optimization)
- [ ] Additional domains: software architecture, ER diagrams, network topology
- [ ] gRPC gateway for high-performance integrations
- [ ] Web UI for interactive diagram editing

## License

MIT

## Acknowledgments

Built on [Penrose](https://penrose.cs.cmu.edu/) by Katherine Ye, Wode Ni, Max Krieger, Dor Ma'ayan, Jenna Wise, Jonathan Aldrich, Joshua Sunshine, and Keenan Crane at Carnegie Mellon University.

> Ye et al. "Penrose: From Mathematical Notation to Beautiful Diagrams." ACM Trans. Graph. 39, 4 (SIGGRAPH 2020).
