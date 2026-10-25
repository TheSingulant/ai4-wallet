# Wallet Preview: read-only DevNet balance and policy provenance

Status: **draft review implementation only**. Not production-approved, merged or deployed.

## Scope
This change exposes the connected Phantom account's **DevNet native SOL** balance, read from the application's fixed `https://api.devnet.solana.com` endpoint. A displayed value is never a mainnet balance, $AI4 balance, transfer allowance, identity verification, or approval.

The UI explicitly labels the local constraint result as a **FIXTURE POLICY ONLY**. `ALLOW` is a demonstration outcome and is not a live decision from `ai4-constrain`.

## Data flow
1. Phantom `connect` supplies the public key only, without handing over private key material or deciding the network.
2. App validates the public key and creates its fixed DevNet `Connection`.
3. A fresh `getGenesisHash()` must match `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` before any balance read. Wrong/missing genesis, timeout and RPC error leave balance **unavailable**, not zero.
4. `getBalance(publicKey, "confirmed")` reads native lamports only, using the existing locked-down DevNet transport (redirect rejection, fixed URL, timeout).
5. Only non-negative safe-integer lamport values are accepted. Exact decimal conversion avoids floating-point rounding.
6. A monotonic local generation and current Phantom public-key/source recheck discard out-of-order reads after disconnect, account change, or reconnect. No local storage.
7. Render a separate text-only readout; do not modify the signing session, frozen binding, transaction, or Phantom signature request.

## Non-goals
No Solana Mainnet, no token balance, no $AI4 SPL balance, no token transfer, swaps, staking, wallet custody, payment processing, signing changes, balance polling, broad public API, cross-chain resolution, production Constrain or Verify service integration, site deployment or domain writes.

## Acceptance / release gates
- `npm ci && npm test && npm run typecheck && npm run build && npm run secret-scan`.
- Tests: correct lamports, wrong genesis, invalid key, timeout, malformed balance, no false zero, UI fixture disclosure.
- Separately review account-change race behavior under an actual Phantom browser session and request sequencing.
- Review RPC privacy: reading a connected public key's balance reveals that public address to the app RPC. Avoid third-party tracking and storage.
- Independently review dependencies, signing boundary and CSP/hosted origin before any production change.
- **Principal approval required for merge and deployment**; no balance lookup can authorize spending.

## Next milestone, not implemented in this PR
Design a **real constraint-decision provenance interface** without opening any production signing or transaction broadcast path. A future decision must identify the actual constrained intent, authenticated evaluator, immutable policy version, expiry, and deterministic output, and independently bind them to exact transaction bytes. Do not treat the current fixture as that decision. Prototype initially offline and fail closed on unavailable verification.
