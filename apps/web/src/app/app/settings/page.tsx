import type { Metadata } from "next";
import { Settings2 } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { SectionCard } from "@/components/shell/section-card";
import { SettingsPanel } from "@/components/shell/settings-panel";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Configure execution mode, default slippage cap, and UI sound preferences saved across browser sessions.",
};

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Configure your execution defaults and UI sound preference. Changes persist automatically across browser sessions."
      />

      <SectionCard
        icon={Settings2}
        title="Preferences"
        description="Saved locally in your browser; Risk Firewall hard caps cannot be bypassed."
      >
        <SettingsPanel />
      </SectionCard>
    </div>
  );
}
