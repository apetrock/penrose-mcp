/**
 * Static catalog of Penrose shape types and their properties.
 * Derived from @penrose/core TypeScript definitions (shape mixin types).
 */

export interface ShapeProperty {
  name: string;
  type: string;
  description: string;
}

export interface ShapeInfo {
  shapeType: string;
  description: string;
  properties: ShapeProperty[];
}

const common: ShapeProperty[] = [
  { name: "name", type: "String", description: "Unique name for this shape instance" },
  { name: "ensureOnCanvas", type: "Boolean", description: "Whether to constrain this shape to stay on canvas" },
];

const stroke: ShapeProperty[] = [
  { name: "strokeWidth", type: "Real", description: "Width of the stroke outline" },
  { name: "strokeStyle", type: "String", description: "Stroke style: 'solid', 'dashed', etc." },
  { name: "strokeColor", type: "Color", description: "Color of the stroke outline" },
  { name: "strokeDasharray", type: "String", description: "SVG stroke-dasharray pattern" },
];

const fill: ShapeProperty[] = [
  { name: "fillColor", type: "Color", description: "Fill color (use rgba() or hsva())" },
];

const center: ShapeProperty[] = [
  { name: "center", type: "Real2", description: "Center position [x, y]" },
];

const rect: ShapeProperty[] = [
  { name: "width", type: "Real", description: "Width of the shape" },
  { name: "height", type: "Real", description: "Height of the shape" },
];

const rotate: ShapeProperty[] = [
  { name: "rotation", type: "Real", description: "Rotation angle in radians" },
];

const scale: ShapeProperty[] = [
  { name: "scale", type: "Real", description: "Uniform scale factor" },
];

const corner: ShapeProperty[] = [
  { name: "cornerRadius", type: "Real", description: "Corner rounding radius" },
];

const arrow: ShapeProperty[] = [
  { name: "startArrowheadSize", type: "Real", description: "Size of the start arrowhead" },
  { name: "endArrowheadSize", type: "Real", description: "Size of the end arrowhead" },
  { name: "startArrowhead", type: "String", description: "Start arrowhead style: 'none', 'straight', 'arrowhead-2', etc." },
  { name: "endArrowhead", type: "String", description: "End arrowhead style: 'none', 'straight', 'arrowhead-2', etc." },
  { name: "flipStartArrowhead", type: "Boolean", description: "Whether to flip the start arrowhead" },
];

const poly: ShapeProperty[] = [
  { name: "points", type: "Real2[]", description: "List of 2D points defining the polygon/polyline vertices" },
];

const stringProps: ShapeProperty[] = [
  { name: "string", type: "String", description: "Text content to display" },
  { name: "fontSize", type: "String", description: "Font size (e.g. '16px')" },
];

export const SHAPE_CATALOG: ShapeInfo[] = [
  {
    shapeType: "Circle",
    description: "A circle defined by center and radius.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...center,
      { name: "r", type: "Real", description: "Radius of the circle" },
    ],
  },
  {
    shapeType: "Ellipse",
    description: "An ellipse defined by center, x-radius, and y-radius.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...center,
      { name: "rx", type: "Real", description: "Horizontal radius" },
      { name: "ry", type: "Real", description: "Vertical radius" },
    ],
  },
  {
    shapeType: "Rectangle",
    description: "A rectangle defined by center, width, and height.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...center,
      ...rotate,
      ...rect,
      ...corner,
    ],
  },
  {
    shapeType: "Polygon",
    description: "A closed polygon defined by a list of vertex points.",
    properties: [...common, ...stroke, ...fill, ...scale, ...poly],
  },
  {
    shapeType: "Polyline",
    description: "An open polyline defined by a list of points.",
    properties: [...common, ...stroke, ...fill, ...scale, ...poly],
  },
  {
    shapeType: "Line",
    description: "A line segment from start to end point.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...arrow,
      { name: "start", type: "Real2", description: "Start point [x, y]" },
      { name: "end", type: "Real2", description: "End point [x, y]" },
      { name: "strokeLinecap", type: "String", description: "Line cap style: 'butt', 'round', 'square'" },
    ],
  },
  {
    shapeType: "Path",
    description: "An SVG path defined by path data. Use interpolateQuadraticFromPoints() or makePath() to generate the 'd' attribute.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...arrow,
      { name: "d", type: "PathCmd", description: "Path data (SVG path commands). Use path functions like interpolateQuadraticFromPoints() to generate." },
      { name: "strokeLinecap", type: "String", description: "Line cap style: 'butt', 'round', 'square'" },
    ],
  },
  {
    shapeType: "Equation",
    description: "A rendered LaTeX equation. Use for mathematical labels.",
    properties: [
      ...common,
      ...fill,
      ...center,
      ...rect,
      ...rotate,
      ...stringProps,
      { name: "ascent", type: "Real", description: "Text ascent metric" },
      { name: "descent", type: "Real", description: "Text descent metric" },
    ],
  },
  {
    shapeType: "Text",
    description: "A plain text label with full font control.",
    properties: [
      ...common,
      ...stroke,
      ...fill,
      ...center,
      ...rect,
      ...rotate,
      ...stringProps,
      { name: "fontFamily", type: "String", description: "CSS font family" },
      { name: "fontStyle", type: "String", description: "CSS font style (normal, italic)" },
      { name: "fontWeight", type: "String", description: "CSS font weight (normal, bold, 100-900)" },
      { name: "fontVariant", type: "String", description: "CSS font variant" },
      { name: "textAnchor", type: "String", description: "SVG text-anchor (start, middle, end)" },
      { name: "lineHeight", type: "String", description: "CSS line-height" },
      { name: "visibility", type: "String", description: "CSS visibility" },
      { name: "ascent", type: "Real", description: "Text ascent metric" },
      { name: "descent", type: "Real", description: "Text descent metric" },
    ],
  },
  {
    shapeType: "Image",
    description: "An embedded image from a URL or path.",
    properties: [
      ...common,
      ...center,
      ...rect,
      ...rotate,
      { name: "href", type: "String", description: "Image URL or file path" },
    ],
  },
  {
    shapeType: "Group",
    description: "A group of shapes, useful for clipping and transformations.",
    properties: [
      ...common,
      { name: "shapes", type: "ShapeList", description: "List of child shapes in this group" },
      { name: "clipPath", type: "ClipData", description: "Clipping path data" },
    ],
  },
];

const catalogMap = new Map<string, ShapeInfo>();
for (const shape of SHAPE_CATALOG) {
  catalogMap.set(shape.shapeType.toLowerCase(), shape);
}

export function getShapeInfo(shapeType: string): ShapeInfo | undefined {
  return catalogMap.get(shapeType.toLowerCase());
}

export function getAllShapeTypes(): string[] {
  return SHAPE_CATALOG.map((s) => s.shapeType);
}
