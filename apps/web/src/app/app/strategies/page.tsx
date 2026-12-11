import type { Metadata } from "next";
import Link from "next/link";
import { Code2, ShieldAlert, ShieldCheck } from "lucide-react";
import { PINE_PRESETS, lintPineScript, sha256Hex } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { StrategiesTable, type StrategyRegistryRow } from "@/components/shell/strategies-table";

export const metadata: Metadata = {
  title: "Strategies",
  description: "Curated Pine Script v5 presets comparing naive 24/7 execution, lookahead traps, and US-session guarded strategies.",
};

export default async function StrategiesPage() {
  const rows: StrategyRegistryRow[] = await Promise.all(
    PINE_PRESETS.map(async (preset) => {
      const lint = lintPineScript(preset.source);
      const hash = await sha256Hex(preset.source);
      return {
        id: preset.id,
        name: preset.name,
        description: preset.description,
        hash,
        errors: lint.errorCount,
        warnings: lint.warningCount,
        diagnostics: lint.diagnostics.map((d) => ({
          ruleId: d.ruleId,
          severity: d.severity,
          line: d.line,
          message: d.message,
        })),
      };
    })
  );

  const cleanCount = rows.filter(
    (s) => s.errors === 0 && s.warnings === 0
  ).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategies"
        description="Built-in Pine Script presets pre-audited by Temper's static AST linter with deterministic SHA-256 digests."
        action={
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Open in Terminal
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard
          icon={Code2}
          label="Built-In Presets"
          value={rows.length}
          sublabel="Pine v5/v6 compatible"
        />
        <KpiCard
          icon={ShieldCheck}
          label="Zero-Issue Presets"
          value={cleanCount}
          sublabel="Clean static forensic audit"
        />
        <KpiCard
          icon={ShieldAlert}
          label="Linter Rule Families"
          value={4}
          sublabel="Lookahead · Repaint · Intrabar · Risk"
        />
      </div>

      <SectionCard
        icon={Code2}
        title="Preset Strategy Registry"
        description="Click any strategy row to expand its full description, SHA-256 digest, and static forensic findings."
      >
        <StrategiesTable rows={rows} />
      </SectionCard>
    </div>
  );
}
