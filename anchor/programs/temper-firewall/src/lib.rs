use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::solana_program::program::invoke_signed;

declare_id!("CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4");

/// Native Solana Ed25519 signature verification program ID.
pub const ED25519_PROGRAM_ID: Pubkey = pubkey!("Ed25519SigVerify111111111111111111111111111");
/// Native Solana Instructions sysvar ID.
pub const SYSVAR_INSTRUCTIONS_ID: Pubkey = pubkey!("Sysvar1nstructions1111111111111111111111111");
/// Jupiter Swap V6 aggregator program ID.
pub const JUPITER_V6_PROGRAM_ID: Pubkey = pubkey!("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4");
/// SPL Token & Token-2022 program IDs for owner ATA validation.
pub const SPL_TOKEN_PROGRAM_ID: Pubkey = pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const SPL_TOKEN_2022_PROGRAM_ID: Pubkey = pubkey!("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

/// Maximum allowlisted funding mints per policy (e.g. USDC + WSOL).
pub const MAX_INPUT_MINTS: usize = 2;
/// Maximum allowlisted tokenized equity mints per policy (e.g. NVDAx, TSLAx, SPYx, QQQx, SPCX, OPENAI...).
pub const MAX_OUTPUT_MINTS: usize = 8;
/// Canonical attestation message byte length:
/// domain(15) + policy(32) + input_mint(32) + output_mint(32) + input_usd_e6(8) + output_usd_e6(8) + attested_at(8) = 135 bytes
pub const ATTESTATION_DOMAIN: &[u8; 15] = b"TEMPER_ATT_V1::";
pub const ATTESTATION_MSG_LEN: usize = 15 + 32 + 32 + 32 + 8 + 8 + 8;

#[program]
pub mod temper_firewall {
    use super::*;

    /// Creates a trader-owned Policy PDA binding delegate, allowlisted funding mints (SOL/WSOL + USDC),
    /// allowlisted tokenized equity mints, USD spend caps, basis spread cap, and `.pine` SHA-256.
    pub fn initialize_policy(
        ctx: Context<InitializePolicy>,
        policy_id: u64,
        delegate: Pubkey,
        oracle_signer: Pubkey,
        allowed_input_mints: Vec<Pubkey>,
        allowed_output_mints: Vec<Pubkey>,
        max_order_usd_e6: u64,
        daily_spend_cap_usd_e6: u64,
        max_basis_bps: u16,
        max_attestation_age_sec: u32,
        script_sha256: [u8; 32],
    ) -> Result<()> {
        validate_policy_params(
            &allowed_input_mints,
            &allowed_output_mints,
            max_order_usd_e6,
            daily_spend_cap_usd_e6,
            max_basis_bps,
            max_attestation_age_sec,
        )?;

        let clock = Clock::get()?;
        let policy = &mut ctx.accounts.policy;
        policy.owner = ctx.accounts.owner.key();
        policy.policy_id = policy_id;
        policy.delegate = delegate;
        policy.oracle_signer = oracle_signer;
        policy.allowed_input_mints = allowed_input_mints;
        policy.allowed_output_mints = allowed_output_mints;
        policy.max_order_usd_e6 = max_order_usd_e6;
        policy.daily_spend_cap_usd_e6 = daily_spend_cap_usd_e6;
        policy.daily_spent_usd_e6 = 0;
        policy.last_reset_day = current_utc_day(clock.unix_timestamp);
        policy.max_basis_bps = max_basis_bps;
        policy.max_attestation_age_sec = max_attestation_age_sec;
        policy.script_sha256 = script_sha256;
        policy.total_executions = 0;
        policy.paused = false;
        policy.bump = ctx.bumps.policy;

        emit!(PolicyInitialized {
            policy: policy.key(),
            owner: policy.owner,
            delegate: policy.delegate,
            policy_id,
            max_order_usd_e6,
            daily_spend_cap_usd_e6,
            max_basis_bps,
            script_sha256,
        });

        Ok(())
    }

    /// Owner-only update of risk levers, allowlists, script SHA-256, or pause state.
    pub fn update_policy(
        ctx: Context<OwnerPolicyAction>,
        delegate: Option<Pubkey>,
        oracle_signer: Option<Pubkey>,
        allowed_input_mints: Option<Vec<Pubkey>>,
        allowed_output_mints: Option<Vec<Pubkey>>,
        max_order_usd_e6: Option<u64>,
        daily_spend_cap_usd_e6: Option<u64>,
        max_basis_bps: Option<u16>,
        max_attestation_age_sec: Option<u32>,
        script_sha256: Option<[u8; 32]>,
        paused: Option<bool>,
    ) -> Result<()> {
        let policy = &mut ctx.accounts.policy;

        let next_inputs = allowed_input_mints.unwrap_or_else(|| policy.allowed_input_mints.clone());
        let next_outputs = allowed_output_mints.unwrap_or_else(|| policy.allowed_output_mints.clone());
        let next_max_order = max_order_usd_e6.unwrap_or(policy.max_order_usd_e6);
        let next_daily_cap = daily_spend_cap_usd_e6.unwrap_or(policy.daily_spend_cap_usd_e6);
        let next_basis = max_basis_bps.unwrap_or(policy.max_basis_bps);
        let next_age = max_attestation_age_sec.unwrap_or(policy.max_attestation_age_sec);

        validate_policy_params(
            &next_inputs,
            &next_outputs,
            next_max_order,
            next_daily_cap,
            next_basis,
            next_age,
        )?;

        if let Some(d) = delegate {
            policy.delegate = d;
        }
        if let Some(o) = oracle_signer {
            policy.oracle_signer = o;
        }
        policy.allowed_input_mints = next_inputs;
        policy.allowed_output_mints = next_outputs;
        policy.max_order_usd_e6 = next_max_order;
        policy.daily_spend_cap_usd_e6 = next_daily_cap;
        policy.max_basis_bps = next_basis;
        policy.max_attestation_age_sec = next_age;
        if let Some(sha) = script_sha256 {
            policy.script_sha256 = sha;
        }
        if let Some(p) = paused {
            policy.paused = p;
        }

        Ok(())
    }

    /// 1-click owner emergency kill-switch: pauses policy, clears delegate, and zeroes spend cap.
    pub fn revoke_policy(ctx: Context<OwnerPolicyAction>) -> Result<()> {
        let policy = &mut ctx.accounts.policy;
        policy.paused = true;
        policy.delegate = Pubkey::default();
        policy.daily_spend_cap_usd_e6 = 0;

        emit!(PolicyRevoked {
            policy: policy.key(),
            owner: policy.owner,
        });

        Ok(())
    }

    /// Atomic pre-trade / in-transaction Risk Firewall check for BOTH `USDC -> <equity>` and `SOL (WSOL) -> <equity>`.
    /// Placed in the same Solana transaction as the Jupiter Swap V1 + SPL Memo v2 instructions;
    /// if ANY rule fails, the entire transaction (including the swap) reverts atomically.
    pub fn verify_and_record_execution(
        ctx: Context<VerifyAndRecordExecution>,
        input_mint: Pubkey,
        output_mint: Pubkey,
        input_amount: u64,
        input_decimals: u8,
        min_output_amount: u64,
        output_decimals: u8,
        input_usd_price_e6: u64,
        output_usd_price_e6: u64,
        attested_at_unix: i64,
        script_sha256: [u8; 32],
    ) -> Result<()> {
        let policy = &mut ctx.accounts.policy;
        require!(!policy.paused, FirewallError::PolicyPaused);
        require_keys_eq!(
            ctx.accounts.delegate.key(),
            policy.delegate,
            FirewallError::UnauthorizedDelegate
        );
        require!(
            policy.allowed_input_mints.contains(&input_mint),
            FirewallError::InputMintNotAllowlisted
        );
        require!(
            policy.allowed_output_mints.contains(&output_mint),
            FirewallError::OutputMintNotAllowlisted
        );
        require!(
            policy.script_sha256 == script_sha256,
            FirewallError::ScriptShaMismatch
        );
        require!(
            input_amount > 0 && min_output_amount > 0 && input_usd_price_e6 > 0 && output_usd_price_e6 > 0,
            FirewallError::InvalidAmountOrPrice
        );
        require!(
            input_decimals <= 12 && output_decimals <= 12,
            FirewallError::InvalidDecimals
        );

        let clock = Clock::get()?;
        let age = clock
            .unix_timestamp
            .checked_sub(attested_at_unix)
            .ok_or(FirewallError::StalePriceAttestation)?;
        require!(
            age >= -15 && age <= policy.max_attestation_age_sec as i64,
            FirewallError::StalePriceAttestation
        );

        // Verify preceding Ed25519SigVerify instruction signed by `policy.oracle_signer`
        // over the canonical CoinGecko price attestation payload.
        let expected_msg = build_attestation_message(
            &policy.key(),
            &input_mint,
            &output_mint,
            input_usd_price_e6,
            output_usd_price_e6,
            attested_at_unix,
        );
        verify_ed25519_attestation(
            &ctx.accounts.instructions_sysvar,
            &policy.oracle_signer,
            &expected_msg,
        )?;

        // Convert input amount (USDC 6dp OR WSOL 9dp OR any SPL input) into micro-USD (6 decimals):
        // spend_usd_e6 = input_amount * input_usd_price_e6 / 10^input_decimals
        let input_scale = 10u128
            .checked_pow(input_decimals as u32)
            .ok_or(FirewallError::MathOverflow)?;
        let spend_usd_e6_u128 = (input_amount as u128)
            .checked_mul(input_usd_price_e6 as u128)
            .ok_or(FirewallError::MathOverflow)?
            .checked_div(input_scale)
            .ok_or(FirewallError::MathOverflow)?;
        let spend_usd_e6 = u64::try_from(spend_usd_e6_u128).map_err(|_| FirewallError::MathOverflow)?;
        require!(spend_usd_e6 > 0, FirewallError::InvalidAmountOrPrice);

        // 1. Per-order USD cap
        require!(
            spend_usd_e6 <= policy.max_order_usd_e6,
            FirewallError::MaxOrderExceeded
        );

        // 2. Rolling 24h UTC daily spend cap
        let today = current_utc_day(clock.unix_timestamp);
        if today > policy.last_reset_day {
            policy.daily_spent_usd_e6 = 0;
            policy.last_reset_day = today;
        }
        let next_daily_spent = policy
            .daily_spent_usd_e6
            .checked_add(spend_usd_e6)
            .ok_or(FirewallError::MathOverflow)?;
        require!(
            next_daily_spent <= policy.daily_spend_cap_usd_e6,
            FirewallError::DailySpendCapExceeded
        );

        // 3. Implied execution price vs. attested CoinGecko equity reference price (basis spread cap)
        // exec_price_usd_e6 = spend_usd_e6 * 10^output_decimals / min_output_amount
        let output_scale = 10u128
            .checked_pow(output_decimals as u32)
            .ok_or(FirewallError::MathOverflow)?;
        let exec_price_usd_e6 = spend_usd_e6_u128
            .checked_mul(output_scale)
            .ok_or(FirewallError::MathOverflow)?
            .checked_div(min_output_amount as u128)
            .ok_or(FirewallError::MathOverflow)?;

        let ref_price = output_usd_price_e6 as u128;
        let diff = if exec_price_usd_e6 >= ref_price {
            exec_price_usd_e6 - ref_price
        } else {
            ref_price - exec_price_usd_e6
        };
        let basis_bps_u128 = diff
            .checked_mul(10_000)
            .ok_or(FirewallError::MathOverflow)?
            .checked_div(ref_price)
            .ok_or(FirewallError::MathOverflow)?;
        require!(
            basis_bps_u128 <= policy.max_basis_bps as u128,
            FirewallError::BasisSpreadExceeded
        );

        policy.daily_spent_usd_e6 = next_daily_spent;
        policy.total_executions = policy
            .total_executions
            .checked_add(1)
            .ok_or(FirewallError::MathOverflow)?;

        emit!(ExecutionApproved {
            policy: policy.key(),
            owner: policy.owner,
            delegate: policy.delegate,
            input_mint,
            output_mint,
            input_amount,
            min_output_amount,
            spend_usd_e6,
            exec_price_usd_e6: exec_price_usd_e6 as u64,
            ref_price_usd_e6: output_usd_price_e6,
            basis_bps: basis_bps_u128 as u16,
            daily_spent_usd_e6: policy.daily_spent_usd_e6,
            total_executions: policy.total_executions,
            timestamp: clock.unix_timestamp,
        });

        Ok(())
    }

    /// F-05 Non-Custodial Guarded Swap CPI:
    /// Enforces all Risk Firewall rules, verifies that `owner_input_ata` has delegated SPL Token Approve
    /// strictly to `policy` PDA (never an EOA), executes Jupiter Swap V6 via `invoke_signed` using `policy`
    /// PDA signer seeds, and enforces strict post-swap SPL token balance invariants:
    ///   - `0 < (pre_in - post_in) <= input_amount`
    ///   - `(post_out - pre_out) >= min_output_amount`
    pub fn execute_guarded_swap<'info>(
        ctx: Context<'_, '_, '_, 'info, ExecuteGuardedSwap<'info>>,
        input_mint: Pubkey,
        output_mint: Pubkey,
        input_amount: u64,
        input_decimals: u8,
        min_output_amount: u64,
        output_decimals: u8,
        input_usd_price_e6: u64,
        output_usd_price_e6: u64,
        attested_at_unix: i64,
        script_sha256: [u8; 32],
        swap_data: Vec<u8>,
    ) -> Result<()> {
        require!(!swap_data.is_empty(), FirewallError::InvalidSwapInstruction);

        let clock = Clock::get()?;
        let policy_key = ctx.accounts.policy.key();

        let (owner, policy_id, bump, delegate_key, spend_usd_e6, exec_price_usd_e6, basis_bps, daily_spent_usd_e6, total_executions) = {
            let policy = &mut ctx.accounts.policy;
            let (spend_usd_e6, exec_price_usd_e6, basis_bps) = verify_and_update_policy_state(
                policy,
                &policy_key,
                &ctx.accounts.delegate.key(),
                &ctx.accounts.instructions_sysvar,
                &clock,
                input_mint,
                output_mint,
                input_amount,
                input_decimals,
                min_output_amount,
                output_decimals,
                input_usd_price_e6,
                output_usd_price_e6,
                attested_at_unix,
                script_sha256,
            )?;
            (
                policy.owner,
                policy.policy_id,
                policy.bump,
                policy.delegate,
                spend_usd_e6,
                exec_price_usd_e6,
                basis_bps,
                policy.daily_spent_usd_e6,
                policy.total_executions,
            )
        };

        // 1. Validate pre-swap owner ATAs and enforce PDA-only SPL Token delegation (F-05)
        let pre_in_state = parse_spl_token_account(&ctx.accounts.owner_input_ata.to_account_info())?;
        require!(
            pre_in_state.mint == input_mint && pre_in_state.owner == owner,
            FirewallError::InvalidTokenAccount
        );
        require!(
            pre_in_state.delegate == Some(policy_key),
            FirewallError::PolicyNotTokenDelegate
        );

        let pre_out_state = parse_spl_token_account(&ctx.accounts.owner_output_ata.to_account_info())?;
        require!(
            pre_out_state.mint == output_mint && pre_out_state.owner == owner,
            FirewallError::InvalidTokenAccount
        );

        // 2. Execute Jupiter Swap V6 via CPI with Policy PDA signer seeds
        let cpi_metas: Vec<AccountMeta> = ctx
            .remaining_accounts
            .iter()
            .map(|acc| {
                let is_signer = acc.is_signer || acc.key() == policy_key;
                if acc.is_writable {
                    AccountMeta::new(acc.key(), is_signer)
                } else {
                    AccountMeta::new_readonly(acc.key(), is_signer)
                }
            })
            .collect();

        let cpi_ix = Instruction {
            program_id: ctx.accounts.swap_program.key(),
            accounts: cpi_metas,
            data: swap_data,
        };

        let policy_id_bytes = policy_id.to_le_bytes();
        let signer_seeds: &[&[u8]] = &[
            b"temper_policy",
            owner.as_ref(),
            &policy_id_bytes,
            &[bump],
        ];
        invoke_signed(&cpi_ix, ctx.remaining_accounts, &[signer_seeds])?;

        // 3. Enforce strict post-swap token balance invariants on owner ATAs
        let post_in_state = parse_spl_token_account(&ctx.accounts.owner_input_ata.to_account_info())?;
        let post_out_state = parse_spl_token_account(&ctx.accounts.owner_output_ata.to_account_info())?;

        let spent = pre_in_state
            .amount
            .checked_sub(post_in_state.amount)
            .ok_or(FirewallError::PostBalanceInvariantFailed)?;
        require!(
            spent > 0 && spent <= input_amount,
            FirewallError::PostBalanceInvariantFailed
        );

        let received = post_out_state
            .amount
            .checked_sub(pre_out_state.amount)
            .ok_or(FirewallError::PostBalanceInvariantFailed)?;
        require!(
            received >= min_output_amount,
            FirewallError::PostBalanceInvariantFailed
        );

        emit!(ExecutionApproved {
            policy: policy_key,
            owner,
            delegate: delegate_key,
            input_mint,
            output_mint,
            input_amount: spent,
            min_output_amount: received,
            spend_usd_e6,
            exec_price_usd_e6,
            ref_price_usd_e6: output_usd_price_e6,
            basis_bps,
            daily_spent_usd_e6,
            total_executions,
            timestamp: clock.unix_timestamp,
        });

        Ok(())
    }

    /// Owner-only close: reclaims Policy PDA rent directly back to the trader's wallet.
    pub fn close_policy(_ctx: Context<ClosePolicy>) -> Result<()> {
        Ok(())
    }
}

struct SplTokenAccountState {
    mint: Pubkey,
    owner: Pubkey,
    amount: u64,
    delegate: Option<Pubkey>,
}

fn parse_spl_token_account(account: &AccountInfo) -> Result<SplTokenAccountState> {
    require!(
        account.owner == &SPL_TOKEN_PROGRAM_ID || account.owner == &SPL_TOKEN_2022_PROGRAM_ID,
        FirewallError::InvalidTokenAccount
    );
    let data = account
        .try_borrow_data()
        .map_err(|_| FirewallError::InvalidTokenAccount)?;
    require!(data.len() >= 165, FirewallError::InvalidTokenAccount);
    // SPL Token Account layout: state byte at offset 108 must be 1 (Initialized)
    require!(data[108] == 1, FirewallError::InvalidTokenAccount);

    let mint = Pubkey::try_from(&data[0..32]).map_err(|_| FirewallError::InvalidTokenAccount)?;
    let owner = Pubkey::try_from(&data[32..64]).map_err(|_| FirewallError::InvalidTokenAccount)?;
    let amount_bytes: [u8; 8] = data[64..72]
        .try_into()
        .map_err(|_| FirewallError::InvalidTokenAccount)?;
    let amount = u64::from_le_bytes(amount_bytes);
    let delegate_opt_bytes: [u8; 4] = data[72..76]
        .try_into()
        .map_err(|_| FirewallError::InvalidTokenAccount)?;
    let delegate = if u32::from_le_bytes(delegate_opt_bytes) == 1 {
        Some(Pubkey::try_from(&data[76..108]).map_err(|_| FirewallError::InvalidTokenAccount)?)
    } else {
        None
    };

    Ok(SplTokenAccountState {
        mint,
        owner,
        amount,
        delegate,
    })
}

#[allow(clippy::too_many_arguments)]
fn verify_and_update_policy_state(
    policy: &mut PolicyAccount,
    policy_key: &Pubkey,
    signer_delegate: &Pubkey,
    instructions_sysvar: &AccountInfo,
    clock: &Clock,
    input_mint: Pubkey,
    output_mint: Pubkey,
    input_amount: u64,
    input_decimals: u8,
    min_output_amount: u64,
    output_decimals: u8,
    input_usd_price_e6: u64,
    output_usd_price_e6: u64,
    attested_at_unix: i64,
    script_sha256: [u8; 32],
) -> Result<(u64, u64, u16)> {
    require!(!policy.paused, FirewallError::PolicyPaused);
    require_keys_eq!(*signer_delegate, policy.delegate, FirewallError::UnauthorizedDelegate);
    require!(
        policy.allowed_input_mints.contains(&input_mint),
        FirewallError::InputMintNotAllowlisted
    );
    require!(
        policy.allowed_output_mints.contains(&output_mint),
        FirewallError::OutputMintNotAllowlisted
    );
    require!(
        policy.script_sha256 == script_sha256,
        FirewallError::ScriptShaMismatch
    );
    require!(
        input_amount > 0 && min_output_amount > 0 && input_usd_price_e6 > 0 && output_usd_price_e6 > 0,
        FirewallError::InvalidAmountOrPrice
    );
    require!(
        input_decimals <= 12 && output_decimals <= 12,
        FirewallError::InvalidDecimals
    );

    let age = clock
        .unix_timestamp
        .checked_sub(attested_at_unix)
        .ok_or(FirewallError::StalePriceAttestation)?;
    require!(
        age >= -15 && age <= policy.max_attestation_age_sec as i64,
        FirewallError::StalePriceAttestation
    );

    let expected_msg = build_attestation_message(
        policy_key,
        &input_mint,
        &output_mint,
        input_usd_price_e6,
        output_usd_price_e6,
        attested_at_unix,
    );
    verify_ed25519_attestation(instructions_sysvar, &policy.oracle_signer, &expected_msg)?;

    let input_scale = 10u128
        .checked_pow(input_decimals as u32)
        .ok_or(FirewallError::MathOverflow)?;
    let spend_usd_e6_u128 = (input_amount as u128)
        .checked_mul(input_usd_price_e6 as u128)
        .ok_or(FirewallError::MathOverflow)?
        .checked_div(input_scale)
        .ok_or(FirewallError::MathOverflow)?;
    let spend_usd_e6 = u64::try_from(spend_usd_e6_u128).map_err(|_| FirewallError::MathOverflow)?;
    require!(spend_usd_e6 > 0, FirewallError::InvalidAmountOrPrice);

    require!(
        spend_usd_e6 <= policy.max_order_usd_e6,
        FirewallError::MaxOrderExceeded
    );

    let today = current_utc_day(clock.unix_timestamp);
    if today > policy.last_reset_day {
        policy.daily_spent_usd_e6 = 0;
        policy.last_reset_day = today;
    }
    let next_daily_spent = policy
        .daily_spent_usd_e6
        .checked_add(spend_usd_e6)
        .ok_or(FirewallError::MathOverflow)?;
    require!(
        next_daily_spent <= policy.daily_spend_cap_usd_e6,
        FirewallError::DailySpendCapExceeded
    );

    let output_scale = 10u128
        .checked_pow(output_decimals as u32)
        .ok_or(FirewallError::MathOverflow)?;
    let exec_price_usd_e6 = spend_usd_e6_u128
        .checked_mul(output_scale)
        .ok_or(FirewallError::MathOverflow)?
        .checked_div(min_output_amount as u128)
        .ok_or(FirewallError::MathOverflow)?;

    let ref_price = output_usd_price_e6 as u128;
    let diff = if exec_price_usd_e6 >= ref_price {
        exec_price_usd_e6 - ref_price
    } else {
        ref_price - exec_price_usd_e6
    };
    let basis_bps_u128 = diff
        .checked_mul(10_000)
        .ok_or(FirewallError::MathOverflow)?
        .checked_div(ref_price)
        .ok_or(FirewallError::MathOverflow)?;
    require!(
        basis_bps_u128 <= policy.max_basis_bps as u128,
        FirewallError::BasisSpreadExceeded
    );

    policy.daily_spent_usd_e6 = next_daily_spent;
    policy.total_executions = policy
        .total_executions
        .checked_add(1)
        .ok_or(FirewallError::MathOverflow)?;

    Ok((spend_usd_e6, exec_price_usd_e6 as u64, basis_bps_u128 as u16))
}

fn current_utc_day(unix_ts: i64) -> i64 {
    unix_ts.div_euclid(86_400)
}

fn validate_policy_params(
    allowed_input_mints: &[Pubkey],
    allowed_output_mints: &[Pubkey],
    max_order_usd_e6: u64,
    daily_spend_cap_usd_e6: u64,
    max_basis_bps: u16,
    max_attestation_age_sec: u32,
) -> Result<()> {
    require!(
        !allowed_input_mints.is_empty() && allowed_input_mints.len() <= MAX_INPUT_MINTS,
        FirewallError::InvalidMintList
    );
    require!(
        !allowed_output_mints.is_empty() && allowed_output_mints.len() <= MAX_OUTPUT_MINTS,
        FirewallError::InvalidMintList
    );
    require!(
        max_order_usd_e6 > 0 && daily_spend_cap_usd_e6 >= max_order_usd_e6,
        FirewallError::InvalidSpendCaps
    );
    require!(
        max_basis_bps > 0 && max_basis_bps <= 1_000,
        FirewallError::InvalidBasisCap
    );
    require!(
        max_attestation_age_sec >= 5 && max_attestation_age_sec <= 300,
        FirewallError::InvalidAttestationAge
    );
    Ok(())
}

pub fn build_attestation_message(
    policy: &Pubkey,
    input_mint: &Pubkey,
    output_mint: &Pubkey,
    input_usd_price_e6: u64,
    output_usd_price_e6: u64,
    attested_at_unix: i64,
) -> [u8; ATTESTATION_MSG_LEN] {
    let mut buf = [0u8; ATTESTATION_MSG_LEN];
    buf[0..15].copy_from_slice(ATTESTATION_DOMAIN);
    buf[15..47].copy_from_slice(policy.as_ref());
    buf[47..79].copy_from_slice(input_mint.as_ref());
    buf[79..111].copy_from_slice(output_mint.as_ref());
    buf[111..119].copy_from_slice(&input_usd_price_e6.to_le_bytes());
    buf[119..127].copy_from_slice(&output_usd_price_e6.to_le_bytes());
    buf[127..135].copy_from_slice(&attested_at_unix.to_le_bytes());
    buf
}

fn read_u16_le(slice: &[u8], offset: usize) -> Option<u16> {
    let bytes: [u8; 2] = slice.get(offset..offset + 2)?.try_into().ok()?;
    Some(u16::from_le_bytes(bytes))
}

/// Scans earlier instructions in Solana's consensus `Instructions` sysvar account for a valid native
/// `Ed25519SigVerify` instruction signed by `expected_signer` over `expected_msg` (inline payload).
fn verify_ed25519_attestation(
    ix_sysvar: &AccountInfo,
    expected_signer: &Pubkey,
    expected_msg: &[u8; ATTESTATION_MSG_LEN],
) -> Result<()> {
    let sysvar_data = ix_sysvar
        .try_borrow_data()
        .map_err(|_| FirewallError::MissingOracleAttestation)?;

    if sysvar_data.len() < 4 {
        return err!(FirewallError::MissingOracleAttestation);
    }

    let num_ixs = read_u16_le(&sysvar_data, 0).ok_or(FirewallError::MissingOracleAttestation)? as usize;
    let current_idx = read_u16_le(&sysvar_data, sysvar_data.len() - 2)
        .ok_or(FirewallError::MissingOracleAttestation)? as usize;

    let scan_end = current_idx.min(num_ixs);
    for idx in 0..scan_end {
        let offset = match read_u16_le(&sysvar_data, 2 + idx * 2) {
            Some(off) => off as usize,
            None => continue,
        };
        let num_accounts = match read_u16_le(&sysvar_data, offset) {
            Some(n) => n as usize,
            None => continue,
        };
        let prog_offset = match offset
            .checked_add(2)
            .and_then(|v| v.checked_add(num_accounts.saturating_mul(33)))
        {
            Some(v) => v,
            None => continue,
        };
        let prog_bytes = match sysvar_data.get(prog_offset..prog_offset + 32) {
            Some(b) => b,
            None => continue,
        };
        if prog_bytes != ED25519_PROGRAM_ID.as_ref() {
            continue;
        }
        let data_len = match read_u16_le(&sysvar_data, prog_offset + 32) {
            Some(l) => l as usize,
            None => continue,
        };
        let data_start = prog_offset + 34;
        let data = match sysvar_data.get(data_start..data_start + data_len) {
            Some(d) => d,
            None => continue,
        };

        // Native Ed25519 instruction header layout (16 bytes for 1 signature):
        // [0]: num_signatures == 1
        // [4..6]: signature_ix_index == 0xFFFF (inline)
        // [6..8]: pubkey_offset, [8..10]: pubkey_ix_index == 0xFFFF
        // [10..12]: message_offset, [12..14]: message_size, [14..16]: message_ix_index == 0xFFFF
        if data.len() < 16 || data[0] != 1 {
            continue;
        }
        let sig_ix = u16::from_le_bytes([data[4], data[5]]);
        let pk_off = u16::from_le_bytes([data[6], data[7]]) as usize;
        let pk_ix = u16::from_le_bytes([data[8], data[9]]);
        let msg_off = u16::from_le_bytes([data[10], data[11]]) as usize;
        let msg_len = u16::from_le_bytes([data[12], data[13]]) as usize;
        let msg_ix = u16::from_le_bytes([data[14], data[15]]);

        if sig_ix != u16::MAX || pk_ix != u16::MAX || msg_ix != u16::MAX {
            continue;
        }
        if msg_len != ATTESTATION_MSG_LEN {
            continue;
        }
        if pk_off + 32 > data.len() || msg_off + msg_len > data.len() {
            continue;
        }
        if &data[pk_off..pk_off + 32] == expected_signer.as_ref()
            && &data[msg_off..msg_off + msg_len] == expected_msg
        {
            return Ok(());
        }
    }

    err!(FirewallError::MissingOracleAttestation)
}

#[account]
pub struct PolicyAccount {
    pub owner: Pubkey,                      // 32
    pub policy_id: u64,                     // 8
    pub delegate: Pubkey,                   // 32
    pub oracle_signer: Pubkey,              // 32
    pub allowed_input_mints: Vec<Pubkey>,   // 4 + 32 * MAX_INPUT_MINTS (68)
    pub allowed_output_mints: Vec<Pubkey>,  // 4 + 32 * MAX_OUTPUT_MINTS (260)
    pub max_order_usd_e6: u64,              // 8
    pub daily_spend_cap_usd_e6: u64,        // 8
    pub daily_spent_usd_e6: u64,            // 8
    pub last_reset_day: i64,                // 8
    pub max_basis_bps: u16,                 // 2
    pub max_attestation_age_sec: u32,       // 4
    pub script_sha256: [u8; 32],            // 32
    pub total_executions: u64,              // 8
    pub paused: bool,                       // 1
    pub bump: u8,                           // 1
}

impl PolicyAccount {
    pub const SPACE: usize = 8 // Anchor discriminator
        + 32 // owner
        + 8  // policy_id
        + 32 // delegate
        + 32 // oracle_signer
        + (4 + 32 * MAX_INPUT_MINTS)
        + (4 + 32 * MAX_OUTPUT_MINTS)
        + 8  // max_order_usd_e6
        + 8  // daily_spend_cap_usd_e6
        + 8  // daily_spent_usd_e6
        + 8  // last_reset_day
        + 2  // max_basis_bps
        + 4  // max_attestation_age_sec
        + 32 // script_sha256
        + 8  // total_executions
        + 1  // paused
        + 1; // bump
}

#[derive(Accounts)]
#[instruction(policy_id: u64)]
pub struct InitializePolicy<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        init,
        payer = owner,
        space = PolicyAccount::SPACE,
        seeds = [b"temper_policy", owner.key().as_ref(), &policy_id.to_le_bytes()],
        bump
    )]
    pub policy: Account<'info, PolicyAccount>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OwnerPolicyAction<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        has_one = owner,
        seeds = [b"temper_policy", owner.key().as_ref(), &policy.policy_id.to_le_bytes()],
        bump = policy.bump
    )]
    pub policy: Account<'info, PolicyAccount>,
}

#[derive(Accounts)]
pub struct VerifyAndRecordExecution<'info> {
    pub delegate: Signer<'info>,
    #[account(
        mut,
        seeds = [b"temper_policy", policy.owner.as_ref(), &policy.policy_id.to_le_bytes()],
        bump = policy.bump
    )]
    pub policy: Account<'info, PolicyAccount>,
    /// CHECK: Verified strictly against Solana's native Instructions sysvar ID.
    #[account(address = SYSVAR_INSTRUCTIONS_ID)]
    pub instructions_sysvar: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct ExecuteGuardedSwap<'info> {
    pub delegate: Signer<'info>,
    #[account(
        mut,
        seeds = [b"temper_policy", policy.owner.as_ref(), &policy.policy_id.to_le_bytes()],
        bump = policy.bump
    )]
    pub policy: Account<'info, PolicyAccount>,
    /// CHECK: Verified in handler as an initialized SPL Token / Token-2022 account owned by policy.owner with delegate == policy.
    #[account(mut)]
    pub owner_input_ata: UncheckedAccount<'info>,
    /// CHECK: Verified in handler as an initialized SPL Token / Token-2022 account owned by policy.owner matching output_mint.
    #[account(mut)]
    pub owner_output_ata: UncheckedAccount<'info>,
    /// CHECK: Verified strictly against Jupiter Swap V6 program ID.
    #[account(address = JUPITER_V6_PROGRAM_ID)]
    pub swap_program: UncheckedAccount<'info>,
    /// CHECK: Verified strictly against Solana's native Instructions sysvar ID.
    #[account(address = SYSVAR_INSTRUCTIONS_ID)]
    pub instructions_sysvar: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct ClosePolicy<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        mut,
        close = owner,
        has_one = owner,
        seeds = [b"temper_policy", owner.key().as_ref(), &policy.policy_id.to_le_bytes()],
        bump = policy.bump
    )]
    pub policy: Account<'info, PolicyAccount>,
}

#[event]
pub struct PolicyInitialized {
    pub policy: Pubkey,
    pub owner: Pubkey,
    pub delegate: Pubkey,
    pub policy_id: u64,
    pub max_order_usd_e6: u64,
    pub daily_spend_cap_usd_e6: u64,
    pub max_basis_bps: u16,
    pub script_sha256: [u8; 32],
}

#[event]
pub struct PolicyRevoked {
    pub policy: Pubkey,
    pub owner: Pubkey,
}

#[event]
pub struct ExecutionApproved {
    pub policy: Pubkey,
    pub owner: Pubkey,
    pub delegate: Pubkey,
    pub input_mint: Pubkey,
    pub output_mint: Pubkey,
    pub input_amount: u64,
    pub min_output_amount: u64,
    pub spend_usd_e6: u64,
    pub exec_price_usd_e6: u64,
    pub ref_price_usd_e6: u64,
    pub basis_bps: u16,
    pub daily_spent_usd_e6: u64,
    pub total_executions: u64,
    pub timestamp: i64,
}

#[error_code]
pub enum FirewallError {
    #[msg("Policy is paused or revoked by the owner.")]
    PolicyPaused,
    #[msg("Signer is not the authorized policy delegate.")]
    UnauthorizedDelegate,
    #[msg("Input funding mint (e.g. USDC/WSOL) is not allowlisted in this policy.")]
    InputMintNotAllowlisted,
    #[msg("Output tokenized equity mint is not allowlisted in this policy.")]
    OutputMintNotAllowlisted,
    #[msg("Pine script SHA-256 does not match the approved policy hash.")]
    ScriptShaMismatch,
    #[msg("Invalid trade amount or reference price.")]
    InvalidAmountOrPrice,
    #[msg("Unsupported token decimal precision.")]
    InvalidDecimals,
    #[msg("Signed CoinGecko price attestation is missing or invalid.")]
    MissingOracleAttestation,
    #[msg("Signed CoinGecko price attestation is stale.")]
    StalePriceAttestation,
    #[msg("Order USD value exceeds policy per-order cap.")]
    MaxOrderExceeded,
    #[msg("Cumulative 24h spend exceeds policy daily spend cap.")]
    DailySpendCapExceeded,
    #[msg("Implied execution price exceeds policy basis spread cap vs. CoinGecko reference.")]
    BasisSpreadExceeded,
    #[msg("Invalid mint allowlist size.")]
    InvalidMintList,
    #[msg("Invalid per-order or daily USD spend caps.")]
    InvalidSpendCaps,
    #[msg("Invalid basis cap (must be 1..=1000 bps).")]
    InvalidBasisCap,
    #[msg("Invalid attestation max age (must be 5..=300 seconds).")]
    InvalidAttestationAge,
    #[msg("Arithmetic overflow during policy calculation.")]
    MathOverflow,
    #[msg("Token account is not a valid initialized SPL Token account owned by policy.owner.")]
    InvalidTokenAccount,
    #[msg("Owner funding token account must delegate SPL Token Approve authority to policyPda.")]
    PolicyNotTokenDelegate,
    #[msg("Post-swap token balance invariant failed (spent > input_amount or received < min_output_amount).")]
    PostBalanceInvariantFailed,
    #[msg("Swap CPI instruction payload cannot be empty.")]
    InvalidSwapInstruction,
}
