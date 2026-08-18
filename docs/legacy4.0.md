# Spice Legacy 4.0

## Purpose

This document freezes the state and design of the pre-refactor Spice implementation as **Legacy 4.0**. It exists as a historical and technical reference before parser/model/layout corrections begin.

Legacy 4.0 is the browser-only SPICE circuit visualizer represented by the `master` branch immediately before the parser refactor started on 2026-08-18.

Baseline source commit before this document was added:

- `fc4a87c5b1c1f7187246ac6286330ae9711f3ead` (`layout`)

## Repository structure

Legacy 4.0 consists of the following top-level files:

- `index.html` — UI, controls, SVG viewport, external library loading.
- `main.js` — global state, SPICE line parsing, UI events, layout dispatch, interaction, export, and common SVG rendering.
- `components.js` — SVG symbol drawing routines.
- `force-layout.js` — custom force-directed node layout.
- `grid-layout.js` — BFS/level-based grid layout.
- `manual-layout.js` — manual node placement and helper arrangements.
- `library-layout.js` — D3, dagre, and ELK layout adapters.
- `backup0.00` — older backup implementation.

There is no build system, package manager, server, or simulation backend. The program is loaded directly by the browser.

## Intended role

Legacy 4.0 is a **netlist-to-SVG visualizer**, not a SPICE simulator.

The effective pipeline is:

```text
SPICE-like text
    -> line/token parser in main.js
    -> components[] + nodes{}
    -> nodePositions{}
    -> SVG symbols and wires
```

It does not compute operating points, transient response, AC response, currents, voltages, or device equations.

## Global data model

The principal mutable globals are:

```text
components
nodes
nodePositions
zoom
pan
currentLayoutType
currentLibraryType
svgElement
```

A typical two-terminal component is represented approximately as:

```js
{
  id,
  type,
  node1,
  node2,
  value
}
```

BJT/MOS devices add `node3` and optionally `node4`.

This representation couples parsing, circuit semantics, layout, and rendering together. That coupling is one of the major reasons Legacy 4.0 is difficult to extend safely.

## UI and features

Legacy 4.0 provides:

- SPICE text input.
- Parse-and-draw action.
- Component and node counts.
- Component table.
- SVG export.
- PNG export through an intermediate canvas.
- Zoom and pan.
- Manual node dragging.
- Position reset.
- Multiple layout modes.

### Layout modes

1. **Custom force-directed layout**
   - fixed GND node
   - inverse-square repulsion
   - component attraction
   - user-adjustable spring/repulsion/iteration parameters

2. **Grid layout**
   - detects voltage-source input nodes where possible
   - assigns levels using graph traversal
   - places GND on the lowest row

3. **Manual layout**
   - draggable nodes
   - circle, horizontal, and vertical helper arrangements

4. **External-library layout**
   - D3.js force layout
   - dagre layered layout
   - ELK layered layout

External libraries are loaded from CDNs in `index.html`.

## Rendered component families

Legacy 4.0 contains dedicated rendering paths for:

- `R` — resistor
- `C` — capacitor
- `L` — inductor
- `V` — voltage source
- `D` — diode
- `Q` — BJT, rendered as an NPN-style symbol
- `M` — MOSFET, rendered as one generic MOSFET symbol

Unknown types fall back to a line plus component label.

## Known parser defects

### 1. BJT model name is interpreted as a fourth node

For a conventional BJT line such as:

```spice
Q1 4 3 0 2N3904
```

Legacy 4.0 executes logic equivalent to:

```js
collector = parts[1]
base      = parts[2]
emitter   = parts[3]
substrate = parts[4]
model     = parts[5]
```

Therefore `2N3904` is incorrectly treated as a substrate/node and the model becomes empty.

This can create a fake circuit node named `2N3904` and corrupt layout/topology.

### 2. BJT and MOSFET syntax are handled by one shared branch

`Q` and `M` are parsed by the same field mapping even though their terminal semantics differ.

A MOSFET conventionally uses drain/gate/source/bulk/model ordering, while a BJT uses collector/base/emitter/model with optional substrate forms depending on dialect/device syntax.

Legacy 4.0 therefore cannot reliably represent MOSFET terminal semantics.

### 3. Voltage-source value truncation

For:

```spice
V1 1 0 DC 5V
```

Legacy 4.0 stores only `parts[3]`, producing:

```text
value = "DC"
```

and loses `5V`.

The same simplistic value extraction is insufficient for source expressions such as `SIN(...)`, `PULSE(...)`, and AC/DC combinations.

### 4. Generic two-node assumption

Everything other than `Q` and `M` is parsed as a two-node component. This blocks or misinterprets many SPICE element families, including controlled sources and subcircuits.

### 5. Dot commands and comments are discarded wholesale

All lines beginning with `.` are skipped. Consequently `.MODEL`, `.SUBCKT`, `.PARAM`, analyses, options, and other directives are not represented.

Continuation lines, inline comments, and richer dialect syntax are not modeled.

## Known rendering limitations

- All `Q` devices are rendered through the NPN renderer; PNP is not distinguished.
- MOSFET polarity/channel subtype is not distinguished.
- Circuit symbol orientation is derived from node positions rather than preserved schematic intent.
- Multi-terminal devices are reduced to a node-centric approximation.
- Ground is represented as a node marker rather than a conventional ground symbol in the topology model.

## Known layout limitations

- The custom force layout is an ad-hoc graph layout rather than a schematic-aware placement engine.
- Wire crossings, component overlap, orthogonal routing, pin direction, and conventional schematic flow are not optimized explicitly.
- `resetPositions()` always calls the generic initializer rather than regenerating the currently selected layout.
- Grid layout calculates a layout width/height from rows, columns, and grid size but does not consistently resize the actual SVG viewport.
- Third/fourth terminals are only partially represented in graph edges, depending on layout implementation.
- Different layout engines do not share a normalized graph abstraction.

## Architectural limitation

The central Legacy 4.0 problem is not merely an individual bug. Parsing, electrical semantics, graph structure, placement, and rendering all depend directly on the same loose global objects.

A safer architecture should separate at least:

```text
1. SPICE lexer/parser
2. normalized circuit model
3. schematic graph / placement model
4. SVG renderer
5. optional simulation adapter
```

The renderer and layout engine should not need to understand raw SPICE token positions.

## Fundamental reconstruction limit

A SPICE netlist generally preserves electrical connectivity but not the original graphical schematic placement. Therefore no implementation can guarantee recovery of the original drawing geometry from an arbitrary netlist alone.

The correct target is:

> generate a topologically correct, readable schematic from the netlist

rather than:

> reproduce the original schematic pixel-for-pixel or placement-for-placement

## Legacy 4.0 preservation policy

This document is the reference for the pre-refactor implementation.

Subsequent work should preserve the historical baseline conceptually while allowing the active source files to evolve. If a behavior is intentionally changed, the new implementation should prefer correct SPICE semantics and a normalized circuit model over compatibility with a known Legacy 4.0 parsing defect.
