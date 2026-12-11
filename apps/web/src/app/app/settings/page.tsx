import type { Metadata } from "next";
import { Activity, Settings2, ShieldCheck } from "lucide-react";
import { MarketDataClient } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { SettingsPanel } from "@/components/shell/settings-panel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
  description: "Configure execution confirmation defaults, slippage bounds, theme, and inspect Solana market telemetry health.",
};

export default async function SettingsPage() {
  const md = new MarketDataClient();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Configure execution confirmation defaults, slippage bounds, theme, and inspect Solana market telemetry health."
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
          label="Key Isolation"
          value="Server-Only"
          sublabel="Zero browser API secrets"
        />
        <KpiCard
          icon={Settings2}
          label="Pre-Flight Gate"
          value="7-Point"
          sublabel="HMAC-SHA256 signed pass"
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
