import { GETTING_STARTED_PAGES } from "./part1-getting-started";
import { CONCEPTS_PAGES } from "./part2-concepts";
import { ARCHITECTURE_PAGES } from "./part3-architecture";
import { ONCHAIN_PAGES } from "./part4-onchain";
import { SECURITY_BENCHMARKS_PAGES } from "./part5-security-benchmarks";
import { ENGINEERING_API_PAGES } from "./part6-challenges-api";
import { DOC_GROUPS, type DocPage } from "./types";

export type { DocBlock, DocPage, DocSection, CalloutTone } from "./types";
export { DOC_GROUPS };

export const ALL_DOC_PAGES: DocPage[] = [
  ...GETTING_STARTED_PAGES,
  ...CONCEPTS_PAGES,
  ...ARCHITECTURE_PAGES,
  ...ONCHAIN_PAGES,
  ...SECURITY_BENCHMARKS_PAGES,
  ...ENGINEERING_API_PAGES,
];

export function getDocPage(slug: string): DocPage | undefined {
  return ALL_DOC_PAGES.find((p) => p.slug === slug);
}

export function getDocHref(slug: string): string {
  return slug === "welcome" ? "/docs" : `/docs/${slug}`;
}

export function getAdjacentDocs(slug: string): { prev: DocPage | null; next: DocPage | null } {
  const idx = ALL_DOC_PAGES.findIndex((p) => p.slug === slug);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? ALL_DOC_PAGES[idx - 1]! : null,
    next: idx < ALL_DOC_PAGES.length - 1 ? ALL_DOC_PAGES[idx + 1]! : null,
  };
}

/** Map legacy /docs?tab=... query params to the new GitBook-grade slug routes. */
export function resolveLegacyTabSlug(tab: string | undefined | null): string | null {
  switch ((tab ?? "").toLowerCase()) {
    case "gate":
      return "pine-linter-and-gate";
    case "firewall":
      return "anchor-firewall";
    case "metrics":
      return "metrics-and-passports";
    case "architecture":
      return "basis-and-clmm";
    case "memo":
      return "jupiter-cpi-and-memo";
    case "api":
      return "api-reference";
    default:
      return null;
  }
}
