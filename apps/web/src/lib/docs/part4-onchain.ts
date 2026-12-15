import type { DocPage } from "./types";

export const ONCHAIN_PAGES: DocPage[] = [
  {
    slug: "anchor-firewall",
    group: "Onchain & Solana",
    title: "Onchain Anchor Risk Firewall (temper_firewall)",
    subtitle:
      "Complete specification of the 975-line Rust Anchor program deployed on Solana Mainnet (CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4) — PolicyAccount PDAs, 135-byte Ed25519 attestations, and PDA-delegated Jupiter CPI.",
    sections: [
      {
        id: "risk-firewall",
        heading: "Why an onchain Risk Firewall is mandatory",
        blocks: [
          {
            type: "p",
            text: "Offchain risk checks in a Node.js worker are necessary but insufficient: if a server key is compromised or a worker bug fires twice, an EOA with an unbounded token approval can drain a trader's wallet. Temper solves this by moving the trust boundary onto Solana consensus inside temper_firewall.",
          },
          {
            type: "callout",
            tone: "tip",
            title: "Non-custodial by construction (F-05)",
            text: "User funds (USDC, WSOL, and tokenized equities) never leave the trader's own Associated Token Accounts (ATAs). The trader grants a bounded SPL Token / Token-2022 Approve allowance strictly to their PolicyAccount PDA — never to the worker EOA. Only the Anchor program can sign CPI transfers using the PDA's canonical seeds, and only after every onchain invariant passes.",
          },
        ],
      },
      {
        id: "policy-pda",
        heading: "PolicyAccount PDA layout & seeds",
        blocks: [
          {
            type: "p",
            text: "Each bot is governed by a deterministic Program Derived Address (PDA) owned by temper_firewall:",
          },
          {
            type: "code",
            lang: "rust",
            filename: "PDA Derivation Seeds",
            code: `seeds = [b"temper_policy", owner.key().as_ref(), &policy_id.to_le_bytes()]`,
          },
          {
            type: "table",
            headers: ["Field", "Rust Type", "Purpose"],
            rows: [
              ["owner", "Pubkey", "Trader wallet; sole authority to update, pause, revoke, or close the PDA"],
              ["policy_id", "u64", "Per-owner nonce allowing multiple independent bots per wallet"],
              ["delegate", "Pubkey", "Worker fee-payer authorized to invoke verify_and_record_execution / execute_guarded_swap"],
              ["oracle_signer", "Pubkey", "Ed25519 public key whose CoinGecko basis attestations this policy trusts"],
              ["allowed_input_mints", "Vec<Pubkey> (max 2)", "Allowlisted funding/input mints (e.g. USDC + WSOL, or [funding, equity] for two-way bots)"],
              ["allowed_output_mints", "Vec<Pubkey> (max 8)", "Allowlisted tokenized equity or settlement output mints"],
              ["max_order_usd_e6", "u64", "Per-trade USD notional cap in micro-USD (1e6 = $1.00)"],
              ["daily_spend_cap_usd_e6", "u64", "Rolling 24h UTC daily spend ceiling in micro-USD"],
              ["daily_spent_usd_e6", "u64", "Cumulative micro-USD spent today; auto-resets when current_utc_day() advances"],
              ["max_basis_bps", "u16", "Maximum allowed |exec_price - attested_ref_price| in basis points (e.g. 75)"],
              ["max_attestation_age_sec", "u32", "Freshness ceiling for signed Ed25519 price attestations"],
              ["script_sha256", "[u8; 32]", "SHA-256 digest of the approved .pine strategy bound to this policy"],
              ["paused", "bool", "Instant kill-switch flag set by owner via update_policy or revoke_policy"],
            ],
          },
        ],
      },
      {
        id: "program-instructions",
        heading: "Program instructions (6 entrypoints)",
        blocks: [
          {
            type: "table",
            headers: ["Instruction", "Authority", "Behavior"],
            rows: [
              ["initialize_policy", "Owner", "Creates PolicyAccount PDA, validates caps & mint allowlists, emits PolicyInitialized"],
              ["update_policy", "Owner", "Updates risk levers, allowlists, delegate, oracle_signer, script_sha256, or paused state"],
              ["revoke_policy", "Owner", "1-click emergency kill-switch: sets paused=true, zeroes delegate & daily_spend_cap_usd_e6, emits PolicyRevoked"],
              ["verify_and_record_execution", "Delegate", "Standalone atomic check (Ed25519 attestation, caps, basis, SHA-256) placed before a swap in the same tx"],
              ["execute_guarded_swap", "Delegate", "Full F-05 guarded CPI: enforces all policy checks, verifies owner_input_ata.delegate == Some(policy), invokes Jupiter via invoke_signed, and asserts strict post-swap balance invariants"],
              ["close_policy", "Owner", "Closes PolicyAccount PDA and returns rent lamports directly to the owner wallet"],
            ],
          },
        ],
      },
      {
        id: "ed25519-attestation",
        heading: "135-byte Ed25519 CoinGecko price attestation",
        blocks: [
          {
            type: "p",
            text: "To support both USDC → equity and SOL (WSOL) → equity (plus two-way SELL) with zero external oracle account bloat, Temper uses Solana's native Ed25519SigVerify precompile and parses the Instructions sysvar directly inside Anchor with zero extra crate dependencies.",
          },
          {
            type: "code",
            lang: "text",
            filename: "Canonical 135-Byte Attestation Layout",
            code: `[ 0.. 15]  domain          = "TEMPER_ATT_V1::"   (15 bytes UTF-8)
[15.. 47]  policy          = PolicyAccount PDA   (32 bytes)
[47.. 79]  input_mint      = Input token mint    (32 bytes)
[79..111]  output_mint     = Output token mint   (32 bytes)
[111..119] input_usd_e6    = Input USD * 1e6     (u64 LE, 8 bytes)
[119..127] output_usd_e6   = Output USD * 1e6    (u64 LE, 8 bytes)
[127..135] attested_at     = Unix timestamp      (i64 LE, 8 bytes)
Total = 135 bytes`,
          },
          {
            type: "p",
            text: "Onchain, temper_firewall verifies: (1) a preceding Ed25519SigVerify instruction exists in Sysvar1nstructions signed by policy.oracle_signer over the exact 135-byte payload; (2) clock.unix_timestamp - attested_at is within [-15s, max_attestation_age_sec]; (3) spend_usd_e6 = input_amount * input_usd_e6 / 10^input_decimals satisfies both max_order_usd_e6 and daily_spend_cap_usd_e6; and (4) implied execution price exec_price_usd_e6 = spend_usd_e6 * 10^output_decimals / min_output_amount lies within ±policy.max_basis_bps of output_usd_e6.",
          },
        ],
      },
      {
        id: "post-swap-invariants",
        heading: "Post-swap SPL / Token-2022 balance invariants",
        blocks: [
          {
            type: "p",
            text: "Inside execute_guarded_swap, temper_firewall snapshots raw SPL Token / Token-2022 account balances on both owner_input_ata and owner_output_ata before and after invoke_signed() to Jupiter Swap V6, reverting the entire transaction if either invariant is violated:",
          },
          {
            type: "code",
            lang: "rust",
            filename: "Post-Swap Balance Assertions",
            code: `let spent    = pre_in_state.amount.checked_sub(post_in_state.amount)?;
let received = post_out_state.amount.checked_sub(pre_out_state.amount)?;
require!(spent > 0 && spent <= input_amount, FirewallError::PostBalanceInvariantFailed);
require!(received >= min_output_amount,       FirewallError::PostBalanceInvariantFailed);`,
          },
        ],
      },
    ],
  },
  {
    slug: "jupiter-cpi-and-memo",
    group: "Onchain & Solana",
    title: "Atomic Jupiter CPI, Token-2022 & SPL Memo v2",
    subtitle:
      "How Temper packs Ed25519 attestation + Anchor Policy PDA CPI + Jupiter SharedAccountsRoute V1 + SPL Memo v2 into a single atomic Solana VersionedTransaction under 1,232 bytes.",
    sections: [
      {
        id: "atomic-tx-anatomy",
        heading: "Anatomy of a single atomic live swap transaction",
        blocks: [
          {
            type: "p",
            text: "Every automated live execution settles as one atomic Solana VersionedTransaction (v0 with Address Lookup Tables). If any check fails — basis breach, slippage breach, stale attestation, paused policy, or insufficient balance — the entire transaction reverts cleanly:",
          },
          {
            type: "list",
            ordered: true,
            items: [
              {
                lead: "Instruction 0 — Ed25519SigVerify:",
                text: "Verifies the oracle's Ed25519 signature over the 135-byte TEMPER_ATT_V1:: CoinGecko price payload.",
              },
              {
                lead: "Instruction 1 (conditional) — CreateAssociatedTokenAccountIdempotent:",
                text: "Only prepended when connection.getAccountInfo(ownerOutputAta) returns null (saving ~70–100 bytes on repeat swaps to stay well under Solana's 1,232-byte packet ceiling).",
              },
              {
                lead: "Instruction 2 — temper_firewall::execute_guarded_swap (CPI → Jupiter SharedAccountsRoute V1):",
                text: "Enforces PolicyAccount PDA rules, executes Jupiter Swap V6 via invoke_signed with policyPda seeds, and asserts post-swap owner ATA balance deltas.",
              },
              {
                lead: "Instruction 3 — SPL Memo v2:",
                text: "Attaches a compact UTF-8 JSON execution receipt (<= 566 bytes) binding the pool, .pine SHA-256, Gate Pass ID, threshold fingerprint, and 3-way prices permanently onchain.",
              },
            ],
          },
        ],
      },
      {
        id: "shared-accounts-token2022",
        heading: "Jupiter SharedAccountsRoute V1, Token-2022 & CPI-safe AMMs",
        blocks: [
          {
            type: "p",
            text: "Making delegated PDA CPI swaps work reliably on Solana Mainnet required four low-level Solana engineering solutions in packages/core/src/solana/firewall-program.ts and packages/core/src/bots/runner.ts:",
          },
          {
            type: "list",
            items: [
              {
                lead: "SharedAccountsRoute V1 (useSharedAccounts: true):",
                text: "Standard Jupiter Route/RouteV2 fails with 0x1789 (InvalidTokenAccount) when user_destination_token_account is owned by the user wallet instead of the signing policyPda. Switching to V1 SharedAccountsRoute succeeded cleanly on Mainnet across Whirlpool (~80.6K CU), Meteora DLMM (~82.0K CU), and Raydium CLMM (~84.9K CU).",
              },
              {
                lead: "Owner ATA Rewriting & Token-2022 Detection:",
                text: "Before building the swap, the runner queries getAccountInfo(inputMint) and getAccountInfo(outputMint) to detect Token-2022 (TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb) vs. legacy SPL Token, derives exact ATAs, and rewrites Jupiter's policyInputAta/policyOutputAta remaining accounts to ownerInputAta/ownerOutputAta while keeping policyPda non-signer in the outer message.",
              },
              {
                lead: "CPI-Safe AMM Allowlist:",
                text: "Live bot quotes route exclusively through CPI-safe standard AMMs (Whirlpool, Raydium CLMM, Meteora DLMM, Raydium, Orca V2, Raydium CP) trying onlyDirectRoutes: true first — avoiding proprietary AMMs (such as GoonFi V2) that reject PDA CPI callers.",
              },
              {
                lead: "Slippage Floor Coupled to Onchain Basis Cap:",
                text: "quoteSlippageBps is clamped to min(35, max(15, floor(maxBasisBps * 0.4))) and minOutputAmountBase is clamped above the onchain BasisSpreadExceeded floor with a 5 bps cushion so normal AMM ticks never trip 0x177b or 0x1783.",
              },
            ],
          },
        ],
      },
      {
        id: "spl-memo-schema",
        heading: "SPL Memo v2 receipt schema (<= 566 bytes)",
        blocks: [
          {
            type: "p",
            text: "Every live swap and Strategy Passport anchor writes a compact, Zod-validated UTF-8 JSON payload to MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr (packages/core/src/solana/memo.ts), strictly bounded to Solana's 566-byte memo limit:",
          },
          {
            type: "code",
            lang: "json",
            filename: "TemperMemoReceipt (typically ~235–260 bytes)",
            code: `{
  "v": 1,
  "app": "temper",
  "pool": "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
  "sha": "b2e71b53f34188b0",
  "gp": "gp_nvda_us_session_v1",
  "tfp": "1ecfa65d8b3aac22",
  "sig_px": 128.01,
  "sim_px": 128.05,
  "jup_px": 128.09,
  "drag_bps": 6.25,
  "basis_bps": 9.15,
  "mode": "auto",
  "ts": 1797178354
}`,
          },
        ],
      },
    ],
  },
];
