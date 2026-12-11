import type { Metadata } from "next";
import Link from "next/link";
import { DocsTabs } from "@/components/marketing/docs-tabs";

export const metadata: Metadata = {
  title: "Docs & Specs",
  description: "7-Point Pre-Flight Gate rules, Risk Firewall policy specification, SPL Memo v2 receipt schema, and honesty boundary.",
};

export default function DocsPage() {
  return (
    <div className="bg-bg text-fg">
      <section className="border-b border-line py-14">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            Documentation
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            Temper Technical Reference
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
            Explore the static Pine AST linter, 70/30 unseen-holdout replay engine, 7-Point
            Pre-Flight Gate, Risk Firewall invariants, and SPL Memo v2 schema.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <DocsTabs />

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6 shadow-card">
            <div>
              <h2 className="text-base font-semibold text-fg">
                Want to see these gates run on real data?
              </h2>
              <p className="mt-1 text-xs text-muted">
                Launch the zero-setup interactive demo or open the full workspace terminal.
              </p>
            </div>
            <div className="flex gap-2.5">
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-4 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Interactive Demo
              </Link>
              <Link
                href="/app"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-opacity hover:opacity-90"
              >
                Open Terminal
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
