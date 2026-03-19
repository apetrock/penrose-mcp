export interface CenterSvgResult {
  svg: string;
  changed: boolean;
  croppedViewBox?: string;
}

/**
 * If a Penrose SVG includes <croppedViewBox>, update root viewBox to match it.
 * This makes the rendered content appear centered in many viewers.
 */
export function centerSvgToCroppedViewBox(svg: string): CenterSvgResult {
  const croppedMatch = svg.match(/<croppedViewBox>([^<]+)<\/croppedViewBox>/);
  if (!croppedMatch) {
    return { svg, changed: false };
  }

  const cropped = croppedMatch[1].trim();
  const viewBoxRegex = /viewBox="[^"]*"/;
  if (!viewBoxRegex.test(svg)) {
    return { svg, changed: false, croppedViewBox: cropped };
  }

  const replaced = svg.replace(viewBoxRegex, `viewBox="${cropped}"`);
  if (replaced === svg) {
    return { svg, changed: false, croppedViewBox: cropped };
  }

  return { svg: replaced, changed: true, croppedViewBox: cropped };
}

