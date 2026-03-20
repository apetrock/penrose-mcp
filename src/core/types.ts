export interface StyleInfo {
  file: string;
  description: string;
}

export interface DomainTags {
  techniques?: string[];
  domains?: string[];
  adjacent_domains?: string[];
  visual_patterns?: string[];
  complexity?: "beginner" | "intermediate" | "advanced";
  use_cases?: string[];
  key_constraints?: string[];
}

export interface ExampleMeta {
  file: string;
  description?: string;
  tags?: DomainTags;
  recommendedStyle?: string;
}

export interface DomainMeta {
  name: string;
  description: string;
  domain: string;
  styles: Record<string, StyleInfo>;
  examples: (string | ExampleMeta)[];
  tags?: DomainTags;
}

export interface DiagnosticHint {
  severity: "info" | "suggestion" | "warning";
  message: string;
  relatedConstraints: string[];
}

export interface DiagramRequest {
  domain: string;
  style: string;
  substance: string;
  variation?: string;
}

export interface EnergyEntry {
  name: string;
  energy: number;
}

export interface DiagramDiagnostics {
  optimizerStatus: string;
  totalEnergy: number;
  constraintEnergies: EnergyEntry[];
  objectiveEnergies: EnergyEntry[];
  warnings: string[];
}

export interface DiagramResult {
  svg: string;
  variation: string;
  diagnostics: DiagramDiagnostics;
  /** The raw Penrose trio used, for parametric re-use */
  trio: {
    domain: string;
    style: string;
    substance: string;
  };
}

export interface DomainInfo {
  name: string;
  description: string;
  domainContent: string;
  styles: Record<string, StyleInfo & { content: string }>;
  examples: Array<{
    file: string;
    content: string;
    description?: string;
    tags?: DomainTags;
    recommendedStyle?: string;
  }>;
}
