import Link from "next/link";
import { ArrowRight, Code2, ShieldAlert, ShieldCheck } from "lucide-react";
import { PINE_PRESETS, lintPineScript, sha256Hex } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";

export default async function StrategiesPage() {
  const inspected = await Promise.all(
    PINE_PRESETS.map(async (preset) => {
      const lint = lintPineScript(preset.source);
      const hash = await sha256Hex(preset.source);
      return {
        preset,
        lint,
        hash,
        errors: lint.errorCount,
        warnings: lint.warningCount,
      };
    })
  );

  const cleanCount = inspected.filter(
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
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard
          icon={Code2}
          label="Built-In Presets"
          value={inspected.length}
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
        description="Compare static forensic findings across naive 24/7 scripts and session-guarded xStocks templates."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="py-3 pr-4 font-medium">Strategy</th>
                <th className="px-4 py-3 font-medium">SHA-256 Digest</th>
                <th className="px-4 py-3 font-medium">Forensic Status</th>
                <th className="py-3 pl-4 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {inspected.map(({ preset, hash, errors, warnings }) => (
                <tr key={preset.id} className="align-top">
                  <td className="py-4 pr-4">
                    <div className="font-medium text-fg">{preset.name}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      {preset.description}
                    </div>
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-muted">
                    {hash.slice(0, 14)}…
                  </td>
                  <td className="px-4 py-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] font-medium text-fg">
                      {errors > 0
                        ? `${errors} error · ${warnings} warn`
                        : warnings > 0
                        ? `${warnings} warning${warnings === 1 ? "" : "s"}`
                        : "CLEAN"}
                    </span>
                  </td>
                  <td className="py-4 pl-4 text-right">
                    <Link
                      href="/app"
                      className="inline-flex items-center gap-1 text-xs font-medium text-fg underline-offset-4 hover:underline"
                    >
                      Load
                      <ArrowRight className="size-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
