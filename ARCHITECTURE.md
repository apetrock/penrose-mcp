# Architecture

## System Overview

Penrose MCP is a diagram generation system built on [CMU's Penrose engine](https://penrose.cs.cmu.edu/). It exposes Penrose's constraint-based diagram compiler as both a CLI tool and an MCP (Model Context Protocol) server, enabling LLM agents and human users to generate mathematical and structural diagrams from declarative descriptions.

```
                    ┌──────────────────────────────┐
                    │        MCP Clients            │
                    │  (Cursor, Claude Desktop,     │
                    │   VS Code, custom agents)     │
                    └──────────┬───────────────────┘
                               │ JSON-RPC (stdio or HTTP)
                    ┌──────────▼───────────────────┐
                    │       MCP Server              │
                    │  tools: render_diagram,       │
                    │         list_domains,         │
                    │         get_domain_info       │
                    │  resources: domain files      │
                    │  prompts: usage guide         │
                    └──────────┬───────────────────┘
                               │
          ┌────────────────────┼────────────────────┐
          │                    │                     │
  ┌───────▼──────┐   ┌────────▼────────┐   ┌───────▼───────┐
  │   Renderer   │   │  Domain Registry │   │   CLI Tool    │
  │  compile()   │   │  scan domains/   │   │  penrose-     │
  │  optimize()  │   │  load meta.json  │   │  render       │
  │  toSVG()     │   │  resolve files   │   │               │
  └───────┬──────┘   └─────────────────┘   └───────────────┘
          │
  ┌───────▼──────┐
  │ @penrose/core│
  │  (v3.3.0)   │
  └──────────────┘
```

## The Penrose Three-Language Model

Penrose uses three domain-specific languages that cleanly separate concerns:

### Domain (.domain)

Declares the **types** and **predicates** for a mathematical or structural domain. This is the ontology -- what kinds of objects exist and what relationships are possible.

```
type Set
predicate Disjoint(Set s1, Set s2)
predicate Subset(Set s1, Set s2)
```

### Style (.style)

Defines the **visual mapping** from abstract objects to concrete shapes. Uses a constraint-based specification where you declare visual properties and relationships, and the optimizer figures out the layout.

```
forall Set x {
  shape x.icon = Circle { }
  shape x.text = Equation { string: x.label }
  ensure contains(x.icon, x.text)
}

forall Set x; Set y
where Subset(x, y) {
  ensure contains(y.icon, x.icon, 5)
}
```

### Substance (.substance)

Declares **specific instances** of objects and relationships. This is the per-diagram input -- the part that changes for each visualization.

```
Set A, B, C
Subset(B, A)
Subset(C, A)
Disjoint(B, C)
AutoLabel All
```

### Why This Matters

The Domain + Style pair is a **reusable library**. Once created, it handles an entire category of diagrams. The Substance program is the only thing that changes per diagram, and it reads almost like natural language -- making it easy for LLMs to generate.

## Core Rendering Pipeline

```
Substance + Domain + Style + Variation Seed
        │
        ▼
   compile()        Parse and type-check all three programs,
        │            generate initial state with random layout
        ▼
   optimize()       Run constrained numerical optimization
        │            (L-BFGS) until constraints are satisfied
        ▼
   toSVG()          Render optimized state to SVG elements
        │
        ▼
   SVG string       Serialized via JSDOM (Node.js doesn't have native DOM)
```

The `variation` seed controls the random initial layout. Different seeds produce different (but equally valid) arrangements of the same diagram. This is exposed to users so they can explore alternatives.

## MCP Server Design

### Transport

- **Phase 1 (current):** stdio transport. The MCP client launches the server as a subprocess. Zero networking, zero auth. Works in Cursor, Claude Desktop, and any local MCP client.
- **Phase 2 (planned):** Streamable HTTP transport. The server runs as a persistent process (in Docker) accepting HTTP connections. Supports multiple clients, sessions, and auth.

The server logic is transport-agnostic. Swapping transport requires changing one import.

### Tools

| Tool | Purpose | Inputs |
|------|---------|--------|
| `list_domains` | Discover available domain+style pairs | (none) |
| `get_domain_info` | Get types, predicates, styles, and examples for a domain | `domainName` |
| `render_diagram` | Compile and render a diagram to SVG | `domainName`/`styleName` or `inlineDomain`/`inlineStyle`, plus `substance` and optional `variation` |

The expected LLM workflow is: `list_domains` → `get_domain_info` → `render_diagram`.

### Resources

Every domain file, style file, and example substance file is exposed as an MCP resource with URIs like:

```
penrose://domains/set-theory/set-theory.domain
penrose://domains/set-theory/venn.style
penrose://domains/set-theory/examples/subset.substance
```

This allows MCP clients to pull in specific files as context without calling a tool.

### Prompts

A `penrose_usage_guide` prompt provides any MCP client with a complete guide to using the Penrose tools -- available domains, substance syntax, workflow tips. This is the MCP-native equivalent of a Cursor skill, accessible to any client.

## Domain Registry

Domains are stored in the `domains/` directory. Each domain is a folder containing:

```
domains/
  set-theory/
    meta.json            # metadata: name, description, styles, examples
    set-theory.domain    # Domain language file
    venn.style           # Style files (one or more)
    tree.style
    examples/
      subset.substance   # Example substance programs
      disjoint.substance
```

`meta.json` is the index:

```json
{
  "name": "set-theory",
  "description": "Set theory domain with types for sets and predicates...",
  "domain": "set-theory.domain",
  "styles": {
    "venn": { "file": "venn.style", "description": "Classic Venn diagram..." },
    "tree": { "file": "tree.style", "description": "Tree layout..." }
  },
  "examples": ["examples/subset.substance", "examples/disjoint.substance"]
}
```

The registry scans `domains/` at startup, parses `meta.json` files, and provides lookup methods. The domains directory can be overridden via the `PENROSE_DOMAINS_DIR` environment variable.

## Bundled Domains (Phase 1)

| Domain | Types | Styles | Use Cases |
|--------|-------|--------|-----------|
| set-theory | Set | venn, tree | Venn diagrams, set containment trees |
| linear-algebra | VectorSpace, Vector, Scalar | vectors | Vector diagrams, basis visualization |
| graphs | Node, Edge | directed, undirected | Network diagrams, dependency graphs |
| euclidean-geometry | Point, Segment, Triangle, ... | geometry | Geometric constructions, proofs |

## Phase 2 Roadmap

### Dockerized Deployment

```
┌─────────────────────────────┐
│     Docker Container        │
│  ┌───────────────────────┐  │
│  │ HTTP Gateway           │  │
│  │ (Streamable HTTP       │  │
│  │  transport)            │  │
│  └──────────┬────────────┘  │
│             │                │
│  ┌──────────▼────────────┐  │
│  │ Penrose MCP Server    │  │
│  │ (same code, different │  │
│  │  transport)           │  │
│  └───────────────────────┘  │
│                              │
│  Port 3000 ◄── HTTP/SSE     │
└─────────────────────────────┘
```

The same server code runs locally (stdio) or in Docker (HTTP). The Dockerfile installs Node.js, copies the built code and domain files, and exposes a port.

### Session State and Parametric Controls

Instead of returning only SVG, the server can store the optimized `PenroseState` per diagram session. This enables:

- **Warm-start re-optimization:** Modify the substance and re-optimize from the current state. Convergence takes milliseconds instead of seconds because the optimizer is already near a local minimum.
- **Parametric knobs:** Expose optimized variables (positions, sizes, colors) as named parameters that users can tweak without re-running the LLM. The first render costs an LLM call; subsequent tweaks are nearly free.

This requires a session store (in-memory for single-instance, Redis/SQLite for multi-instance).

### New Domain Creation

Power users or the LLM itself can author new Domain + Style pairs for new verticals:

- Software architecture (services, databases, queues)
- ER diagrams (entities, relationships)
- Network topology (routers, switches, links)
- Financial flows (accounts, transactions)

Each new domain pair opens an entire category of diagrams.

### Revenue Model Concept

- Credit-based pricing: upfront credit packs, per-render charges
- Simple diagrams = 1 credit, complex = 3-5 credits
- Free tier with limited renders for adoption
- Voluntary revenue share with CMU (Penrose creators) for endorsement and collaboration
- The LLM call is the dominant cost per render (~$0.02-0.08); Penrose optimization is negligible

### gRPC Gateway

For high-performance integrations, a gRPC gateway in front of the Node.js server could provide:

- Typed protobuf messages
- Bidirectional streaming for parametric control sessions
- Lower overhead than HTTP/JSON for high-frequency tweaking
