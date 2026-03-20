import type { DiagramDiagnostics, DiagnosticHint } from "./types.js";

type HintRule = (diagnostics: DiagramDiagnostics) => DiagnosticHint[];

function parseConstraintName(name: string): { fn: string; args: string[] } {
  const match = name.match(/^(\w+)\((.+)\)$/);
  if (!match) return { fn: name, args: [] };
  return { fn: match[1], args: match[2].split(",").map((s) => s.trim()) };
}

const competingVerticalDisjoint: HintRule = (d) => {
  const hints: DiagnosticHint[] = [];
  const hotConstraints = d.constraintEnergies.filter((c) => c.energy > 1.0);
  const satisfiedConstraints = d.constraintEnergies.filter((c) => c.energy <= 1.0);

  for (const hot of hotConstraints) {
    const parsed = parseConstraintName(hot.name);
    if (parsed.fn !== "above" && parsed.fn !== "below") continue;

    for (const sat of satisfiedConstraints) {
      const satParsed = parseConstraintName(sat.name);
      if (satParsed.fn !== "disjoint") continue;
      const overlap = parsed.args.filter((a) => satParsed.args.includes(a));
      if (overlap.length >= 1) {
        hints.push({
          severity: "suggestion",
          message: `Vertical ordering (${hot.name}) is fighting separation (${sat.name}) — try reducing the gap or making the vertical constraint soft (encourage instead of ensure).`,
          relatedConstraints: [hot.name, sat.name],
        });
      }
    }
  }
  return hints;
};

const nearVsDisjoint: HintRule = (d) => {
  const hints: DiagnosticHint[] = [];
  const hotObjectives = d.objectiveEnergies.filter((o) => o.energy > 100);
  const satisfiedConstraints = d.constraintEnergies.filter((c) => c.energy <= 1.0);

  for (const hot of hotObjectives) {
    const parsed = parseConstraintName(hot.name);
    if (parsed.fn !== "near" && parsed.fn !== "nearPt") continue;

    for (const sat of satisfiedConstraints) {
      const satParsed = parseConstraintName(sat.name);
      if (satParsed.fn !== "disjoint") continue;
      const overlap = parsed.args.filter((a) => satParsed.args.includes(a));
      if (overlap.length >= 1) {
        hints.push({
          severity: "warning",
          message: `near(${parsed.args.join(", ")}) and disjoint(${satParsed.args.join(", ")}) are opposing — disjoint wins as a constraint, near wastes energy as an objective. Remove one or adjust spacing.`,
          relatedConstraints: [hot.name, sat.name],
        });
      }
    }
  }
  return hints;
};

const crowdedLabel: HintRule = (d) => {
  const hints: DiagnosticHint[] = [];
  const hotConstraints = d.constraintEnergies.filter((c) => c.energy > 1.0);

  const labelMentions = new Map<string, string[]>();
  for (const c of hotConstraints) {
    const parsed = parseConstraintName(c.name);
    if (parsed.fn !== "notTooClose" && parsed.fn !== "disjoint") continue;
    for (const arg of parsed.args) {
      if (arg.includes(".text") || arg.includes(".label")) {
        const base = arg.split(".")[0];
        if (!labelMentions.has(base)) labelMentions.set(base, []);
        labelMentions.get(base)!.push(c.name);
      }
    }
  }

  for (const [label, constraints] of labelMentions) {
    if (constraints.length >= 5) {
      hints.push({
        severity: "suggestion",
        message: `Label "${label}" appears in ${constraints.length} unsatisfied spacing constraints — it may be in a congested area. Try increasing canvas size or reducing nearby elements.`,
        relatedConstraints: constraints,
      });
    }
  }
  return hints;
};

const highEnergyAllSatisfied: HintRule = (d) => {
  const allConstraintsSatisfied = d.constraintEnergies.every((c) => c.energy <= 1.0);
  if (!allConstraintsSatisfied) return [];
  if (d.totalEnergy <= 100) return [];

  return [{
    severity: "info",
    message: `Layout is valid but strained (total energy: ${d.totalEnergy.toFixed(1)}). All constraints are satisfied, but objectives are pulling hard. Try a different variation seed for a potentially better arrangement.`,
    relatedConstraints: [],
  }];
};

const boxTighteningBlocked: HintRule = (d) => {
  const hints: DiagnosticHint[] = [];
  const satisfiedContains = d.constraintEnergies.filter(
    (c) => c.energy <= 1.0 && parseConstraintName(c.name).fn === "contains",
  );
  const hotShrink = d.objectiveEnergies.filter((o) => {
    const parsed = parseConstraintName(o.name);
    return (
      o.energy > 100 &&
      (parsed.fn === "lessThan" ||
        parsed.fn === "greaterThan" ||
        parsed.fn === "minSize" ||
        parsed.fn === "maxSize")
    );
  });

  if (satisfiedContains.length > 0 && hotShrink.length > 0) {
    hints.push({
      severity: "suggestion",
      message: `Containment constraints are satisfied but size objectives have high energy — boxes may not be able to shrink further without violating containment. Consider relaxing size targets or giving contained elements more room.`,
      relatedConstraints: [
        ...satisfiedContains.map((c) => c.name),
        ...hotShrink.map((o) => o.name),
      ],
    });
  }
  return hints;
};

const HINT_RULES: HintRule[] = [
  competingVerticalDisjoint,
  nearVsDisjoint,
  crowdedLabel,
  highEnergyAllSatisfied,
  boxTighteningBlocked,
];

export function generateHints(diagnostics: DiagramDiagnostics): DiagnosticHint[] {
  const hints: DiagnosticHint[] = [];
  for (const rule of HINT_RULES) {
    hints.push(...rule(diagnostics));
  }
  return hints;
}
