#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const corePkgPath = fileURLToPath(new URL("../packages/core/package.json", import.meta.url));
const { Connection, Keypair, VersionedTransaction } = createRequire(corePkgPath)("@solana/web3.js");

const RPC_URL = process.env.SOLANA_RPC_URL ?? "http://127.0.0.1:8899";
const APP_URL = process.env.TEMPER_APP_URL ?? "http://127.0.0.1:3000";
const FUNDING_ASSET = (process.env.TEMPER_TEST_ASSET ?? "SOL").toUpperCase() === "USDC" ? "USDC" : "SOL";

function resolveKeypairPath() {
  const candidates = [
    process.env.SOLANA_KEYPAIR_PATH,
    path.join(os.homedir(), ".config/solana/devnet-deployer.json"),
    path.join(os.homedir(), ".config/solana/id.json"),
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("No Solana keypair file found. Set SOLANA_KEYPAIR_PATH.");
}

async function main() {
  const kpPath = resolveKeypairPath();
  const kp = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(fs.readFileSync(kpPath, "utf8")))
  );
  const conn = new Connection(RPC_URL, "confirmed");

  console.log(`[fork-test] Wallet: ${kp.publicKey.toBase58()}`);
  console.log(`[fork-test] RPC:    ${RPC_URL}`);
  console.log(`[fork-test] Asset:  ${FUNDING_ASSET} -> NVDAx`);

  // 1. Create encrypted bot + unsigned atomic setup tx (initialize_policy + WSOL wrap + SPL Approve)
  const createRes = await fetch(`${APP_URL}/api/bots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: `NVDAx Fork DCA (${FUNDING_ASSET})`,
      ownerWallet: kp.publicKey.toBase58(),
      poolAddress: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
      timeframe: "1h",
      fundingAsset: FUNDING_ASSET,
      orderUsd: 10,
      maxOrderUsd: 25,
      dailySpendCapUsd: 50,
      maxBasisBps: 250,
      maxDrawdownPct: 10,
      executionMode: "LIVE",
      source:
        '//@version=5\nstrategy("NVDAx Fork DCA", overlay=true)\nema20 = ta.ema(close, 20)\nif close > 0 and strategy.position_size == 0\n    strategy.entry("DCA", strategy.long)\n    strategy.exit("Stop", from_entry="DCA", stop=close * 0.94)\n',
    }),
  });
  const created = await createRes.json();
  if (!createRes.ok || !created.bot) {
    throw new Error(`POST /api/bots failed: ${JSON.stringify(created)}`);
  }
  console.log(`1) Bot created: ${created.bot.id} (Policy PDA: ${created.bot.policyPda})`);

  if (!created.unsignedSetupTransaction) {
    throw new Error("Server did not return unsignedSetupTransaction. Is Surfpool running on SOLANA_RPC_URL?");
  }

  // 2. Sign and submit initialize_policy + WSOL wrap + SPL Approve to Surfpool
  const setupTx = VersionedTransaction.deserialize(
    Buffer.from(created.unsignedSetupTransaction, "base64")
  );
  setupTx.sign([kp]);
  const setupSig = await conn.sendRawTransaction(setupTx.serialize(), {
    skipPreflight: false,
  });
  await conn.confirmTransaction(setupSig, "confirmed");
  console.log(`2) Policy PDA + Approve confirmed: ${setupSig}`);

  await fetch(`${APP_URL}/api/bots/${created.bot.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ setupSignature: setupSig }),
  });

  // 3. Trigger live atomic swap tick (Ed25519 CoinGecko Attestation + temper_firewall + Jupiter + Memo)
  const tickRes = await fetch(`${APP_URL}/api/bots/${created.bot.id}/tick`, {
    method: "POST",
  });
  const tick = await tickRes.json();
  console.log("3) Atomic tick result:");
  console.log(JSON.stringify(tick.execution ?? tick, null, 2));
}

main().catch((err) => {
  console.error("[fork-test] Failed:", err);
  process.exit(1);
});
