import type { Metadata } from "next";
import { BotDetailDashboard } from "@/components/BotDetailDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bot Dashboard · Temper",
  description:
    "Inspect live trading volume, bought and sold totals, firewall guardrails, and on-chain Solana receipts for a Policy PDA.",
};

export default async function BotPolicyDashboardPage({
  params,
}: {
  params: Promise<{ pda: string }>;
}) {
  const { pda } = await params;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <BotDetailDashboard policyPda={decodeURIComponent(pda)} />
    </div>
  );
}
