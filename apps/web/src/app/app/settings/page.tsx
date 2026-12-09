import { Activity, Settings2, ShieldCheck } from "lucide-react";
import { MarketDataClient } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { SettingsPanel } from "@/components/shell/settings-panel";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const md = new MarketDataClient();
  const budget = await md.getCreditBudget();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Configure execution confirmation defaults, slippage bounds, monochrome theme, and inspect Solana market telemetry health."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard
          icon={Activity}
          label="Telemetry Mode"
          value={md.hasLiveApiKey ? "Live API" : "Fixture"}
          sublabel="Solana Onchain Telemetry"
        />
        <KpiCard
          icon={ShieldCheck}
          label="API Plan"
          value={budget.plan}
          sublabel="Server-only key isolation"
        />
        <KpiCard
          icon={Settings2}
          label="Remaining Credits"
          value={budget.currentRemainingMonthlyCredits.toLocaleString()}
          sublabel="Monthly allowance"
        />
      </div>

      <SectionCard
        icon={Settings2}
        title="Terminal Preferences"
        description="Saved locally in your browser session; Risk Firewall hard caps cannot be bypassed."
      >
        <SettingsPanel />
      </SectionCard>
    </div>
  );
}
