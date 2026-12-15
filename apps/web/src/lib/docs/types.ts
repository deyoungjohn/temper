export type CalloutTone = "info" | "tip" | "warn" | "danger";

export type DocBlock =
  | { type: "p"; text: string }
  | { type: "callout"; tone: CalloutTone; title?: string; text: string }
  | { type: "code"; lang: string; filename?: string; code: string }
  | { type: "list"; ordered?: boolean; items: Array<{ lead?: string; text: string }> }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "kv"; items: Array<{ label: string; value: string; href?: string }> }
  | { type: "cards"; items: Array<{ title: string; description: string; href: string }> };

export interface DocSection {
  id: string;
  heading: string;
  blocks: DocBlock[];
}

export interface DocPage {
  slug: string;
  group:
    | "Getting Started"
    | "Concepts"
    | "Architecture"
    | "Onchain & Solana"
    | "Security & Benchmarks"
    | "Engineering & API";
  title: string;
  shortTitle?: string;
  subtitle: string;
  sections: DocSection[];
}

export const DOC_GROUPS: ReadonlyArray<DocPage["group"]> = [
  "Getting Started",
  "Concepts",
  "Architecture",
  "Onchain & Solana",
  "Security & Benchmarks",
  "Engineering & API",
];
