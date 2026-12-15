import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DocsShell } from "@/components/docs/docs-shell";

export const metadata: Metadata = {
  title: {
    default: "Documentation",
    template: "%s | Temper Docs",
  },
  description:
    "GitBook-grade technical documentation for Temper: Pine Script execution engine, 7-Point Preflight Gate, Solana Anchor Risk Firewall, Jupiter SharedAccountsRoute CPI, 53-strategy benchmark, and HTTP API.",
};

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <DocsShell>{children}</DocsShell>;
}
